import RAPIER from '../../core/vendor/rapier.mjs';
import {random,clamp} from '../optics/physics.js';
import {common,keys,number,integer} from '../shared/validate.js';
import {FIXTURES,CONTROLS,coilVertices} from './geometry.js';
import {CENTER,fieldAt,settle,meterReading,currentReading,sampleCurrentReading,RANGES} from './physics.js';
import {SWITCH} from '../hall-gradient/geometry.js';
import {targetGradient} from '../hall-gradient/physics.js';
let initialized;const GAP=.001,LIMIT=.002,zero={x:0,y:0,z:0},v=a=>({x:a[0],y:a[1],z:a[2]});
export async function createHallWorld(config){
 const gradient=config.task==='hall-gradient';
 const seed=common(config,gradient?'hall-gradient':'hall'),rng=random(seed),instrument=keys(config.instrument??{},['meter'],'instrument'),initial=keys(config.initial??{},['turns','carrierDensity','thickness','referenceK','coilCurrent','sampleCurrent','x','y','z','angle','power','coilReverse','sampleReverse','selected','voltageOffset','contactOffset',...(gradient?['upperTurns','topology']:[])],'initial');
 const meter=instrument.meter??'digital';if(!['digital','analog'].includes(meter))throw Error('Invalid meter');
 const thickness=number(initial.thickness??[.04,.05,.06][Math.floor(rng()*3)],.04,.06,'thickness');
 const s={task:config.task,seed,instrument:{meter},turns:integer(initial.turns??Math.round(1000+rng()*500),800,1700,'turns'),n:number(initial.carrierDensity??(2.1+rng()*1.7)*1e20,2e20,4e20,'carrierDensity'),thickness,referenceK:number(initial.referenceK??400,250,500,'referenceK'),targetCurrent:1.5,
 coilCurrent:number(initial.coilCurrent??(1.1+rng()*.7),0,2,'coilCurrent'),sampleCurrent:number(initial.sampleCurrent??(2+rng()*4),0,8,'sampleCurrent'),coilActual:0,indication:0,heating:0,zeroAdjust:0,range:1,rangePosition:1,selected:initial.selected??'X',power:initial.power??false,coilReverse:initial.coilReverse??false,sampleReverse:initial.sampleReverse??false,
 x:number(initial.x??(rng()-.5)*20,-40,40,'x'),y:number(initial.y??(rng()-.5)*14,-20,20,'y'),z:number(initial.z??(145+rng()*28),145,175,'z'),angle:number(initial.angle??(rng()-.5)*50,-180,180,'angle'),held:null,time:0,action_index:0,phase:'active',result:null,clicks:[],maxPenetration:0,samples:{}};
 if(!['R','X'].includes(s.selected))throw Error('Invalid selected');for(const k of ['power','coilReverse','sampleReverse'])if(typeof s[k]!=='boolean')throw Error('Invalid '+k);
 for(const id of ['R','X'])s.samples[id]={rho:id==='R'?.0015:.0025,contactOffset:number(initial.contactOffset??((rng()-.5)*.24),-.2,.2,'contactOffset'),thermal:number(initial.voltageOffset??((rng()-.5)*.004),-.005,.005,'voltageOffset'),seebeck:(rng()-.5)*.0001,nernst:(rng()-.5)*.035};
 // Separate deterministic nuisance stream preserves every original target draw.
 // Hall coefficient of a heated semiconductor is not invariant under excitation.
 if(!gradient){const e=random(seed+91073);s.heatResponse={};for(const id of ['R','X'])
  s.heatResponse[id]={linear:1.7+.6*e(),quadratic:2.3+.4*e()};}
 if(gradient){
  const topology=initial.topology??'same';
  if(!['same','opposing'].includes(topology))throw Error('Invalid topology');
  s.gradient={upperTurns:integer(initial.upperTurns??Math.round(s.turns*(.86+.28*rng())),
   Math.ceil(s.turns*84/100),Math.floor(s.turns*116/100),'upperTurns'),selector:topology==='same'?0:1,upperActual:0};
  s.evidence=[];
 }
 const truth=gradient?targetGradient(s.turns,s.gradient.upperTurns,s.targetCurrent):{B:fieldAt(CENTER,s.turns,s.targetCurrent)[2],n:s.n};
 initialized??=RAPIER.init();await initialized;const physics=new RAPIER.World(zero),fixed=[],moving=[];
 function addFixed(desc,pos,id){const b=physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...pos));fixed.push({c:physics.createCollider(desc,b),id});}
 for(const f of FIXTURES)addFixed(RAPIER.ColliderDesc.cuboid(...f.size.map(x=>x/2)),f.pos,f.id);
 if(gradient)addFixed(RAPIER.ColliderDesc.cuboid(...SWITCH.size.map(x=>x/2)),SWITCH.center,'selector');
 for(const a of coilVertices())addFixed(RAPIER.ColliderDesc.convexHull(a),[0,0,0],'coil');
 for(const c of Object.values(CONTROLS))addFixed(RAPIER.ColliderDesc.cuboid(10,5,10),c.p,'control');
 const body=physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
 const cube=(size,pos,id)=>{const c=physics.createCollider(RAPIER.ColliderDesc.cuboid(...size.map(x=>x/2)).setTranslation(...pos),body);moving.push({c,id,pos});return c;};
 cube([88,110,12],[0,0,18.001],'carriage');
 const top=cube([72,52,10],[0,s.y,29.002],'slide'),stems=[],heads=[];
 for(const x of [-20,20]){
  stems.push(cube([6,6,105],[x,s.y+23,s.z-52.5],'stem'));
  const h=cube([18,14,2.5],[x,s.y,s.z-1.5],'sample');heads.push(h);
  for(const side of [-1,1])heads.push(cube([2,28,5],[x+side*11,s.y+12,s.z],'fork'));heads.push(cube([24,5,5],[x,s.y+23,s.z-2.5],'fork')); 
 }
 function sync(){body.setTranslation(v([s.x,0,0]),true);top.setTranslationWrtParent(v([0,s.y,29.002]));for(let i=0;i<2;i++){const x=i?20:-20;stems[i].setTranslationWrtParent(v([x,s.y+23,s.z-52.5]));const a=s.angle*Math.PI/180,q={x:Math.sin(a/2),y:0,z:0,w:Math.cos(a/2)};heads[i*4].setTranslationWrtParent(v([x,s.y+1.5*Math.sin(a),s.z-1.5*Math.cos(a)]));heads[i*4].setRotationWrtParent(q);for(let j=1;j<=2;j++)heads[i*4+j].setTranslationWrtParent(v([x+(j===1?-11:11),s.y+12,s.z]));heads[i*4+3].setTranslationWrtParent(v([x,s.y+23,s.z-2.5]));}physics.propagateModifiedBodyPositionsToColliders();}
 function penetration(){let p=0;for(const a of moving)for(const b of fixed){if(a.id==='carriage'&&b.id==='rail')continue;const c=a.c.contactCollider(b.c,0);if(c)p=Math.max(p,-c.distance);}return p;}
 function audit(){const p=penetration();s.maxPenetration=Math.max(s.maxPenetration,p);return {mode:'rigid guided carrier with collision-tested translation and rotation',max_penetration:p,max_recorded_penetration:s.maxPenetration,contact_gap:GAP,shaft_bore_radial_clearance:.2,rotor_fork_clearance:1,field:'finite winding Biot-Savart quadrature',time:s.time};}
 function change(k,value){const before=s[k],d=value-before,n=Math.max(1,Math.ceil(Math.abs(d)/(k==='angle'?.25:.2)));for(let i=1;i<=n;i++){const last=s[k];s[k]=before+d*i/n;sync();if(penetration()>LIMIT){let lo=last,hi=s[k];for(let j=0;j<12;j++){s[k]=(lo+hi)/2;sync();if(penetration()>0)hi=s[k];else lo=s[k];}s[k]=lo;sync();break;}}audit();}
 function pick(id){if(id==='carriage')s.held=id;}
 function move(d){if(s.held==='carriage')change('x',clamp(s.x+d[0],-40+GAP,40-GAP));}
 function rotate(a){if(s.held==='carriage')change('angle',clamp(s.angle+(a.pitch??0),-180,180));}
 function release(){s.held=null;}
 function turn(id,t){if(id==='winding'&&gradient)s.gradient.selector=clamp(s.gradient.selector+t*4,0,1);
 else if(id==='coil')s.coilCurrent=clamp(s.coilCurrent+t*.5,0,2);else if(id==='sample')s.sampleCurrent=clamp(s.sampleCurrent+t*2,0,8);else if(id==='range'){s.rangePosition=clamp(s.rangePosition+t*4,0,2);s.range=Math.round(s.rangePosition);}else if(id==='lateral')change('y',clamp(s.y+t*4,-20,20));else if(id==='height')change('z',clamp(s.z+t*4,145,175));else if(id==='angle')change('angle',clamp(s.angle+t*30,-180,180));}
 function press(id){if(id==='power')s.power=!s.power;else if(id==='coilReverse')s.coilReverse=!s.coilReverse;else if(id==='sampleReverse')s.sampleReverse=!s.sampleReverse;else if(id==='select')s.selected=s.selected==='R'?'X':'R';}
 function advance(seconds){for(let t=0;t<seconds-1e-12;){const dt=Math.min(.05,seconds-t);settle(s,dt);t+=dt;}}
 function answer(a){
  if(gradient){
   const gradientError=Math.abs(a.G/truth.G-1),zeroError=Math.abs(a.z0-truth.z0);
   const ok=gradientError<=.035&&zeroError<=.45;
   s.result={submitted:a,relative_errors:{G:gradientError},absolute_errors:{z0:zeroError},
    tolerances:{G:.035,z0:.45},score:Number(ok)};
  }else{
   const errors={B:Math.abs(a.B-truth.B)/truth.B,n:Math.abs(a.n-s.n)/s.n};
   const ok=Number.isFinite(a.B)&&Number.isFinite(a.n)&&errors.B<=.03&&errors.n<=.04;
   s.result={submitted:a,relative_errors:errors,tolerances:{B:.03,n:.04},score:ok?1:0};
  }
  s.phase=s.result.score?'success':'failure';
 }
 sync();if(audit().max_penetration>LIMIT){physics.free();throw Error('Initial geometry overlaps');}
 return {state:s,pick,move,rotate,release,turn,press,advance,answer,audit,reading:()=>meterReading(s),currentReading:()=>currentReading(s),sampleCurrentReading:()=>sampleCurrentReading(s),truth:()=>({...truth}),destroy(){physics.free();}};
}
