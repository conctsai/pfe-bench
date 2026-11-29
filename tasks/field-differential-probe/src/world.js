import RAPIER from '../../core/vendor/rapier.mjs';
import {quaternion} from '../../core/geometry.js';
import {random,clamp} from '../optics/physics.js';
import {common,keys,number} from '../shared/validate.js';
import {G,FIXTURES,CONTROL_SOLIDS,PROBE,insideElectrode,edgeDistance} from './geometry.js';
import {solveField,potentialAt,fieldAt,relaxMeter,meterIndication} from './physics.js';
let initialized;const GAP=.001,LIMIT=.002,axes=['x','y','z'],zero={x:0,y:0,z:0},vec=a=>({x:a[0],y:a[1],z:a[2]});
function rotateVector(v,q){const [x,y,z]=v,tx=2*(q.y*z-q.z*y),ty=2*(q.z*x-q.x*z),tz=2*(q.x*y-q.y*x);return [x+q.w*tx+q.y*tz-q.z*ty,y+q.w*ty+q.z*tx-q.x*tz,z+q.w*tz+q.x*ty-q.y*tx];}
function qpose(p){const q=quaternion(p);return {x:q[0],y:q[1],z:q[2],w:q[3]};}
export async function createFieldWorld(config){
 const seed=common(config,'field'),rng=random(seed),instrument=keys(config.instrument??{},['meter','electrodes'],'instrument'),initial=keys(config.initial??{},['voltage','sourceVoltage','zeroError','point','electrodes','pose','power','reverse','meterPower','shorted'],'initial');
 const meter=instrument.meter??'digital',kind=instrument.electrodes??'disks';if(!['analog','digital'].includes(meter)||!['disks','plates'].includes(kind))throw Error('Invalid instrument');
 const targetVoltage=number(initial.voltage??(6+rng()*4),4,12,'voltage'),point=initial.point??[Math.round((rng()-.5)*4)*5,Math.round((rng()-.5)*4)*5];if(!Array.isArray(point)||point.length!==2)throw Error('Invalid point');point.forEach(v=>number(v,-45,45,'point'));
 const electrodes=initial.electrodes??[0,1].map(i=>({kind:kind==='disks'?'disk':'plate',x:(i?1:-1)*(100+rng()*15),y:(i?1:-1)*(25+rng()*20),...(kind==='disks'?{radius:15+rng()*8}:{width:12+rng()*6,height:65+rng()*20})}));
 if(!Array.isArray(electrodes)||electrodes.length!==2)throw Error('Invalid electrodes');
 for(const e of electrodes){keys(e,e.kind==='disk'?['kind','x','y','radius']:['kind','x','y','width','height'],'electrode');if(!['disk','plate'].includes(e.kind))throw Error('Invalid electrode kind');number(e.x,-135,135,'electrode.x');number(e.y,-65,65,'electrode.y');if(e.kind==='disk')number(e.radius,10,28,'electrode.radius');else{number(e.width,8,25,'electrode.width');number(e.height,45,100,'electrode.height');}if(edgeDistance(e,...point)<45)throw Error('P is too close to an electrode');}
 if(Math.hypot(electrodes[0].x-electrodes[1].x,electrodes[0].y-electrodes[1].y)<140)throw Error('Electrodes are too close');
 const pose={x:G.center[0]+rng()*40-20,y:-90,z:95,pitch:0,yaw:0,roll:(rng()-.5)*30,...keys(initial.pose??{},['x','y','z','pitch','yaw','roll'],'pose')};for(const [k,v]of Object.entries(pose))number(v,k==='z'?-10:k==='x'?-440:k==='y'?-260:-180,k==='z'?250:k==='x'?420:k==='y'?260:180,'pose.'+k);
 for(const k of ['power','reverse','meterPower','shorted'])if(initial[k]!==undefined&&typeof initial[k]!=='boolean')throw Error('Invalid '+k);
 const s={task:'field',seed,instrument:{meter,electrodes:kind},targetVoltage,voltage:number(initial.sourceVoltage??clamp(targetVoltage+(rng()-.5)*1.2,0,12),0,12,'sourceVoltage'),point:point.slice(),electrodes:structuredClone(electrodes),zeroError:number(initial.zeroError??((rng()-.5)*.08),-.1,.1,'zeroError'),zeroAdjust:0,pose,power:initial.power??true,reverse:initial.reverse??false,meterPower:initial.meterPower??true,shorted:initial.shorted??false,held:null,fallSpeed:0,reading:0,needleVelocity:0,time:0,action_index:0,phase:'active',result:null,clicks:[],maxPenetration:0};
 const unit=solveField({electrodes,voltage:1}),truthUnit=fieldAt(unit,...point),truth={Ex:truthUnit.Ex*targetVoltage,Ey:truthUnit.Ey*targetVoltage};let excitation=s.power?s.voltage*(s.reverse?-1:1):0,fieldRevision=1;
 // Exact linear superposition is the PDE solution for a new source voltage;
 // geometry is fixed, so the expensive matrix factor/iteration is reused.
 function updateField(){excitation=s.power?s.voltage*(s.reverse?-1:1):0;fieldRevision++;}
 initialized??=RAPIER.init();await initialized;const physics=new RAPIER.World(zero),fixed=[],moving=[];
 function addFixed(desc,position,id){const body=physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...position)),c=physics.createCollider(desc,body);fixed.push({c,id});}
 for(const f of FIXTURES)addFixed(RAPIER.ColliderDesc.cuboid(...f.size.map((v,i)=>(v+(['board','meter','source'].includes(f.id)&&i<2?2:0))/2)),f.position,f.id);
 for(const f of CONTROL_SOLIDS)addFixed(f.type==='box'?RAPIER.ColliderDesc.cuboid(...f.size.map(v=>v/2)):RAPIER.ColliderDesc.cylinder(f.length/2,f.radius).setRotation({x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2}),f.position,f.id);
 for(const f of FIXTURES.filter(f=>['board','meter','source'].includes(f.id)))for(const x of [-f.size[0]/2+12,f.size[0]/2-12])for(const y of [-f.size[1]/2+12,f.size[1]/2-12]){addFixed(RAPIER.ColliderDesc.cylinder(3,7).setRotation({x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2}),[f.position[0]+x,f.position[1]+y,f.position[2]-f.size[2]/2-3],'foot');addFixed(RAPIER.ColliderDesc.cylinder(.65,2.4).setRotation({x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2}),[f.position[0]+x,f.position[1]+y,f.position[2]+f.size[2]/2+1],'case-bolt');}
 for(const x of [-375,15])for(const y of [-152,152]){addFixed(RAPIER.ColliderDesc.cuboid(8,6,1),[x,y,25],'clip');addFixed(RAPIER.ColliderDesc.cylinder(.65,2).setRotation({x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2}),[x,y,26.5],'clip-bolt');}
 for(let i=0;i<electrodes.length;i++){const e=electrodes[i],desc=e.kind==='disk'?RAPIER.ColliderDesc.cylinder(8,e.radius).setRotation({x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2}):RAPIER.ColliderDesc.cuboid(e.width/2,e.height/2,8);addFixed(desc,[G.center[0]+e.x,e.y,G.surface+8],'electrode:'+i);}
 for(const e of electrodes){addFixed(RAPIER.ColliderDesc.cylinder(1.5,7).setRotation({x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2}),[G.center[0]+e.x,e.y,G.surface+17],'terminal-base');addFixed(RAPIER.ColliderDesc.cylinder(5.5,5.5).setRotation({x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2}),[G.center[0]+e.x,e.y,G.surface+23.5],'terminal');}
 for(const p of [[125,211,51],[285,211,51],[125,0,63],[285,0,63]])addFixed(RAPIER.ColliderDesc.cylinder(7.5,7).setRotation({x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2}),[p[0],p[1],p[2]+6],'terminal');
 const body=physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
 for(const p of PROBE){const d=p.type==='ball'?RAPIER.ColliderDesc.ball(p.radius):RAPIER.ColliderDesc.cylinder(p.length/2,p.radius).setRotation({x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2});d.setTranslation(...p.position);moving.push({c:physics.createCollider(d,body),spec:p});}
 function sync(){body.setTranslation(vec(axes.map(k=>s.pose[k])),false);body.setRotation(qpose(s.pose),false);physics.propagateModifiedBodyPositionsToColliders();}
 function bounds(o){const p=o.c.translation(),q=o.c.rotation(),shape=o.c.shape;let ext;if(shape instanceof RAPIER.Ball)ext=[shape.radius,shape.radius,shape.radius];else if(shape instanceof RAPIER.Cylinder){const a=rotateVector([0,1,0],q);ext=a.map(v=>Math.abs(v)*shape.halfHeight+Math.sqrt(Math.max(0,1-v*v))*shape.radius);}else{const h=shape.halfExtents,columns=[[h.x,0,0],[0,h.y,0],[0,0,h.z]].map(v=>rotateVector(v,q));ext=axes.map((_,i)=>columns.reduce((a,v)=>a+Math.abs(v[i]),0));}return axes.map((k,i)=>[p[k]-ext[i],p[k]+ext[i]]);}
 function audit(){let penetration=0;for(const a of moving)for(const b of fixed){const c=a.c.contactCollider(b.c,0);if(c)penetration=Math.max(penetration,-c.distance);}s.maxPenetration=Math.max(s.maxPenetration,penetration);return {mode:'3D swept compound probe with gravity translation',contact_gap:GAP,max_penetration:penetration,max_recorded_penetration:s.maxPenetration,solver:{method:'Shortley-Weller SOR with insulated outer edge',spacing:unit.spacing,residual:unit.residual,iterations:unit.iterations,fieldRevision}};}
 function translate(delta){let fraction=1;const v=vec(delta);for(const a of moving){const ab=bounds(a),swept=ab.map(([lo,hi],i)=>[lo+Math.min(0,delta[i]),hi+Math.max(0,delta[i])]);for(const b of fixed){const bb=bounds(b);if(swept.some(([lo,hi],i)=>lo>bb[i][1]+GAP||hi<bb[i][0]-GAP))continue;
   if(ab.some(([lo,hi],i)=>(lo>=bb[i][1]-LIMIT&&delta[i]>=0)||(hi<=bb[i][0]+LIMIT&&delta[i]<=0)))continue;
   const c=a.c.contactCollider(b.c,GAP*3);if(c&&c.distance<GAP*3&&(c.normal1.x*v.x+c.normal1.y*v.y+c.normal1.z*v.z)<-1e-7)continue;
   const hit=a.c.castCollider(v,b.c,zero,GAP,1,false);if(hit){let t=Math.max(0,hit.time_of_impact);const ap=a.c.translation(),ar=a.c.rotation(),bp=b.c.translation(),br=b.c.rotation();for(let k=0;k<8;k++){const at=vec(axes.map((axis,j)=>ap[axis]+delta[j]*t)),ct=a.c.shape.contactShape(at,ar,b.c.shape,bp,br,.2);if(!ct)break;const speed=ct.normal1.x*v.x+ct.normal1.y*v.y+ct.normal1.z*v.z;if(speed<1e-7||Math.abs(ct.distance-GAP)<.00001)break;t=clamp(t+(ct.distance-GAP)/speed,0,1);}fraction=Math.min(fraction,t);}
  }}axes.forEach((k,i)=>s.pose[k]+=delta[i]*fraction);sync();audit();return fraction;}
 function tip(){const p=moving[0].c.translation();return [p.x,p.y,p.z];}
 function contact(){const p=tip(),x=p[0]-G.center[0],y=p[1],z=p[2]-G.tipRadius;
  for(const f of fixed.filter(f=>f.id.startsWith('electrode:'))){const c=moving[0].c.contactCollider(f.c,LIMIT*2);if(c&&c.distance<=LIMIT*2){const i=Number(f.id.split(':')[1]);return {kind:'electrode',electrode:i,x:c.point2.x-G.center[0],y:c.point2.y,voltage:i===0?excitation:0};}}
  if(x< -G.width/2||x>G.width/2||Math.abs(y)>G.height/2||Math.abs(z-G.surface)>LIMIT*2||electrodes.some(e=>insideElectrode(e,x,y)))return null;
  return {kind:'sheet',x,y,voltage:potentialAt(unit,x,y)*excitation};
 }
 function measurement(){const c=contact();return {contact:c,...meterIndication(s,s.shorted||!!c),excitation,shorted:s.shorted};}
 const display=()=>measurement().display;
 function pick(id){if(id==='probe'){s.held='probe';s.fallSpeed=0;}}
 function move(d){if(s.held!=='probe')return;const to=axes.map((k,i)=>clamp(s.pose[k]+d[i],i===0?-440:i===1?-280:-10,i===0?420:i===1?280:250)-s.pose[k]);translate(to);}
 function rotate(a){if(s.held!=='probe')return;const start={...s.pose},steps=Math.max(1,Math.ceil(Math.max(...['pitch','yaw','roll'].map(k=>Math.abs(a[k]??0)))/.25));let last={...s.pose};for(let i=1;i<=steps;i++){for(const k of ['pitch','yaw','roll'])s.pose[k]=start[k]+(a[k]??0)*i/steps;sync();let penetration=0;for(const p of moving)for(const f of fixed){const c=p.c.contactCollider(f.c,0);if(c)penetration=Math.max(penetration,-c.distance);}if(penetration>LIMIT){s.pose={...last};sync();break;}last={...s.pose};}audit();}
 function release(){s.held=null;s.fallSpeed=0;}
 function turn(id,turns){if(id==='source:voltage'){s.voltage=clamp(s.voltage+16*turns,0,12);updateField();}if(id==='meter:zero')s.zeroAdjust=clamp(s.zeroAdjust+.1*turns,-.2,.2);}
 function press(id){if(id==='source:power'){s.power=!s.power;updateField();}if(id==='source:reverse'){s.reverse=!s.reverse;updateField();}if(id==='meter:power')s.meterPower=!s.meterPower;if(id==='meter:short')s.shorted=!s.shorted;}
 function advance(seconds){for(let t=0;t<seconds-1e-12;){const dt=Math.min(1/120,seconds-t);if(!s.held){s.fallSpeed=Math.max(-200,s.fallSpeed-9806.65*dt);if(translate([0,0,s.fallSpeed*dt])<.999)s.fallSpeed=0;}const c=contact(),target=s.meterPower?(s.shorted?0:c?.voltage??0)+s.zeroError+s.zeroAdjust:0;relaxMeter(s,target,dt);t+=dt;}}
 function answer(a){const error=Math.hypot(a.Ex-truth.Ex,a.Ey-truth.Ey),tolerance=.04*Math.max(10,Math.hypot(truth.Ex,truth.Ey)),ok=Number.isFinite(a.Ex)&&Number.isFinite(a.Ey)&&error<=tolerance;s.result={submitted:a,error,tolerance,score:ok?1:0};s.phase=ok?'success':'failure';}
 sync();if(audit().max_penetration>LIMIT){physics.free();throw Error('Initial probe intersects an instrument');}
 return {state:s,pick,move,rotate,release,turn,press,advance,answer,audit,measurement,display,tip,truth:()=>({...truth}),unitField:unit,destroy(){physics.free();}};
}
