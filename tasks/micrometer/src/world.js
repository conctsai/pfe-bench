import RAPIER from '../../core/vendor/rapier.mjs';
import {quaternion} from '../../core/geometry.js';
import {random,clamp} from '../optics/physics.js';
import {keys,number,common} from '../shared/validate.js';
import {solids,boxVertices,PITCH,RANGE} from './geometry.js';
import {digitalReadout} from './reading.js';
let initialized;
export const GAP=.001,LIMIT=.002;
const xyz=['x','y','z'],zero={x:0,y:0,z:0},vec=a=>({x:a[0],y:a[1],z:a[2]}),dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const overlap=(a,b,pad=0)=>a.every(([l,h],i)=>l<=b[i][1]+pad&&h>=b[i][0]-pad);
function qpose(p){const q=quaternion(p);return {x:q[0],y:q[1],z:q[2],w:q[3]};}
function bounds(o){
 const p=o.c.translation(),q=o.c.rotation();
 const vs=o.vertices.map(([x,y,z])=>{const tx=2*(q.y*z-q.z*y),ty=2*(q.z*x-q.x*z),tz=2*(q.x*y-q.y*x);return [p.x+x+q.w*tx+q.y*tz-q.z*ty,p.y+y+q.w*ty+q.z*tx-q.x*tz,p.z+z+q.w*tz+q.x*ty-q.y*tx];});
 o.bounds=[0,1,2].map(i=>[Math.min(...vs.map(v=>v[i])),Math.max(...vs.map(v=>v[i]))]);
}
export async function createMicrometerWorld(config){
 const seed=common(config,'micrometer'),rng=random(seed),instrument=keys(config.instrument??{},['kind','material'],'instrument'),initial=keys(config.initial??{},['diameter','length','zeroError','opening','supportTop','pose','locked'],'initial');
 const kind=instrument.kind??'mechanical',material=instrument.material??'steel';if(!['mechanical','digital'].includes(kind)||!['steel','copper'].includes(material))throw Error('Invalid instrument');
 const D=number(initial.diameter??(.4+rng()*3.2),.2,5,'diameter'),length=number(initial.length??50,40,60,'length'),pose={x:8+rng()*3,y:-60,z:D/2+GAP,pitch:0,yaw:0,roll:(rng()-.5)*20,...keys(initial.pose??{},['x','y','z','pitch','yaw','roll'],'pose')};
 for(const [k,v]of Object.entries(pose))number(v,k==='z'?0:-180,k==='z'?150:180,'pose.'+k);
 const s={task:'micrometer',seed,instrument:{kind,material},diameter:D,length,zeroError:number(initial.zeroError??((rng()<.5?-1:1)*(.01+rng()*.06)),-.1,.1,'zeroError'),opening:number(initial.opening??(15+rng()*5),0,25,'opening'),supportTop:number(initial.supportTop??40,8,62,'supportTop'),pose,held:null,locked:initial.locked??false,power:true,displayZero:0,ratchetAngle:0,time:0,action_index:0,phase:'active',result:null,clicks:[],evidence:[],maxPenetration:0};
 if(typeof s.locked!=='boolean')throw Error('Invalid locked');
 initialized??=RAPIER.init();await initialized;const physics=new RAPIER.World(zero),spec=solids(kind),fixed=[],moving=[],support=[];
 function add(part,list){
  let vertices,desc;
  if(part.type==='box'){vertices=boxVertices(part.size);desc=RAPIER.ColliderDesc.cuboid(...part.size.map(v=>v/2));}
  else if(part.type==='cylinder'){
   const r=part.r,l=part.length;vertices=boxVertices(part.axis==='x'?[l,2*r,2*r]:part.axis==='z'?[2*r,2*r,l]:[2*r,l,2*r]);
   // Hull orientation and rendered cylinder use the same local axis.
   const ring=Array.from({length:128},(_,i)=>{const a=i*2*Math.PI/128;return [r*Math.cos(a),r*Math.sin(a)];});
   vertices=[-l/2,l/2].flatMap(v=>ring.map(([a,b])=>part.axis==='x'?[v,a,b]:part.axis==='z'?[a,b,v]:[a,v,b]));
   desc=part.tag==='wire'?RAPIER.ColliderDesc.cylinder(l/2,r):RAPIER.ColliderDesc.convexHull(new Float32Array(vertices.flat()));
  }else{vertices=part.vertices;desc=RAPIER.ColliderDesc.convexHull(new Float32Array(vertices.flat()));}
  const body=physics.createRigidBody(RAPIER.RigidBodyDesc.fixed()),c=physics.createCollider(desc,body),o={...part,b:body,c,vertices};list.push(o);return o;
 }
 for(const p of spec.fixed)add(p,fixed);for(const p of spec.moving)add(p,moving);for(const p of spec.support)add(p,support);
 const wire=add({type:'cylinder',r:D/2,length,axis:'y',tag:'wire'},[]);
 function sync(){
  for(const o of [...fixed,...moving,...support]){const p=o.pos??[0,0,0],dx=moving.includes(o)?s.opening+(o.calibrated?s.zeroError:0):0;let dz=support.includes(o)?s.supportTop:0;
   if(o.tag==='support-stem'){dz=(s.supportTop+2)/2;if(o.height!==s.supportTop){o.height=s.supportTop;const l=Math.max(.1,s.supportTop-6);o.vertices=[-l/2,l/2].flatMap(y=>Array.from({length:64},(_,i)=>[2*Math.cos(i*Math.PI/32),y,2*Math.sin(i*Math.PI/32)]));o.c.setShape(new RAPIER.Cylinder(l/2,2));o.b.setRotation({x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2},false);}}
   o.b.setTranslation(vec([p[0]+dx,p[1],p[2]+dz]),false);}
  wire.b.setTranslation(vec(xyz.map(k=>s.pose[k])),false);wire.b.setRotation(qpose(s.pose),false);physics.propagateModifiedBodyPositionsToColliders();for(const o of [...fixed,...moving,...support,wire])bounds(o);
 }
 function sweep(parts,targets,d,gap=GAP){
  if(Math.hypot(...d)<1e-10)return {fraction:1,hit:null};let fraction=1,hit=null;const velocity=vec(d);
  for(const a of parts){const swept=a.bounds.map(([l,h],i)=>[l+Math.min(0,d[i]),h+Math.max(0,d[i])]);for(const b of targets){
   if(!overlap(swept,b.bounds,GAP*2))continue;
   if(d.some((v,i)=>Math.abs(v)<1e-12&&(a.bounds[i][0]>=b.bounds[i][1]-LIMIT||a.bounds[i][1]<=b.bounds[i][0]+LIMIT)))continue;
   const c=a.c.contactCollider(b.c,GAP*3);if(c&&c.distance<=GAP*3&&dot(c.normal1,velocity)<=Math.hypot(...d)*.002)continue;
   const cast=a.c.castCollider(velocity,b.c,zero,gap,1,false);if(!cast||cast.time_of_impact<0)continue;
   let t=cast.time_of_impact;const ap=a.c.translation(),ar=a.c.rotation(),bp=b.c.translation(),br=b.c.rotation();
   for(let i=0;i<6;i++){const at=vec(xyz.map((k,j)=>ap[k]+d[j]*t)),ct=a.c.shape.contactShape(at,ar,b.c.shape,bp,br,.05);if(!ct)break;const speed=dot(ct.normal1,velocity);if(speed<1e-7||Math.abs(ct.distance-gap)<.00002)break;t=clamp(t+(ct.distance-gap)/speed,0,1);}
   if(t<fraction){fraction=t;hit={from:a.tag,to:b.tag};}
  }}return {fraction,hit};
 }
 function contacts(parts=[wire],targets=[...fixed,...moving,...support],margin=.008){
  const out=[];for(const a of parts)for(const b of targets){if(!overlap(a.bounds,b.bounds,margin))continue;const c=a.c.contactCollider(b.c,margin);if(c&&c.distance<=margin)out.push({from:a.tag,to:b.tag,distance:c.distance});}return out;
 }
 function penetration(){return Math.max(0,...contacts([wire],[...fixed,...moving,...support],0).map(c=>-c.distance),...contacts(moving,fixed,0).map(c=>-c.distance),...contacts(support,[...fixed,...moving],0).map(c=>-c.distance));}
 function record(){s.maxPenetration=Math.max(s.maxPenetration,penetration());s.evidence.push({step:s.action_index,opening:s.opening,reading:reading(),contacts:contacts(),pose:{...s.pose}});if(s.evidence.length>2000)s.evidence.splice(0,500);}
 function translate(d){const stop=sweep([wire],[...fixed,...moving,...support],d);xyz.forEach((k,i)=>s.pose[k]+=d[i]*stop.fraction);sync();return stop;}
 function slide(delta){
  if(s.locked)return;delta=clamp(s.opening+delta,0,RANGE)-s.opening;
  const a=sweep(moving,[wire,...fixed,...support], [delta,0,0],GAP);let travel=delta*a.fraction;s.opening+=travel;sync();
  if(a.hit?.to==='wire'){
   const rest=delta-travel,stationary=[...fixed,...support],b=sweep([wire],stationary,[rest,0,0]),c=sweep(moving,stationary,[rest,0,0],GAP),p=rest*Math.min(b.fraction,c.fraction);s.pose.x+=p;s.opening+=p;sync();
  }
  // Mechanical anvil stop alone defines zero, never the unknown wire diameter.
  if(s.opening<.0021&&contacts(moving,[wire],.01).length===0){s.opening=0;sync();}
 }
 function setSupport(top){
  const d=clamp(top,8,62)-s.supportTop,old=s.supportTop,resting=contacts([wire],support,.01).length>0;
  // Only the top pads translate; telescoping stems stay inside their base bores.
  const pads=support.filter(o=>o.tag==='support');
  if(d<0){s.supportTop+=d;sync();if(resting&&!s.held)translate([0,0,d]);}
  else{const obstacles=[...fixed,...moving],a=sweep(pads,obstacles,[0,0,d]),b=sweep(pads,[wire],[0,0,d]);let t=Math.min(a.fraction,b.fraction);s.supportTop+=d*t;sync();if(b.hit&&b.fraction<=a.fraction){const left=d*(a.fraction-t),stop=sweep([wire],obstacles,[0,0,left]);s.pose.z+=left*stop.fraction;s.supportTop+=left*stop.fraction;sync();}}
  return s.supportTop-old;
 }
 function reading(){if(kind==='digital')return Number(digitalReadout(s));return Math.round((s.opening+s.zeroError)/.01)*.01;}
 function pick(id){if(id==='wire')s.held='wire';}
 function move(d){if(s.held==='wire')translate(d);record();}
 function rotate(a){
  if(s.held!=='wire')return;const start={...s.pose},n=Math.max(1,Math.ceil(Math.max(...['pitch','yaw','roll'].map(k=>Math.abs(a[k]??0)))/.25));let last={...start};
  for(let i=1;i<=n;i++){for(const k of ['pitch','yaw','roll'])s.pose[k]=start[k]+(a[k]??0)*i/n;sync();if(penetration()>LIMIT){const next={...s.pose};let lo=0,hi=1;for(let j=0;j<16;j++){const t=(lo+hi)/2;for(const k of ['pitch','yaw','roll'])s.pose[k]=last[k]+(next[k]-last[k])*t;sync();if(penetration()>LIMIT)hi=t;else lo=t;}for(const k of ['pitch','yaw','roll'])s.pose[k]=last[k]+(next[k]-last[k])*lo;sync();break;}last={...s.pose};}record();
 }
 function release(){if(s.held){s.held=null;translate([0,0,-200]);record();}}
 function turn(id,turns){
  if(id==='support'){setSupport(s.supportTop+2*turns);record();return;}
  if(s.held)return;
  if(id==='thimble'||id==='ratchet'){slide(-turns*PITCH);if(id==='ratchet'&&!s.locked)s.ratchetAngle-=turns*2*Math.PI;record();}
  else if(id==='lock'){s.locked=turns>0;record();}
 }
 function press(id){if(id==='zero'&&kind==='digital'&&s.power)s.displayZero=s.opening+s.zeroError;else if(id==='power'&&kind==='digital')s.power=!s.power;record();}
 function answer(a){const error=Math.abs(a.D-s.diameter),tolerance=kind==='digital'?.006:.015,ok=Number.isFinite(a.D)&&error<=tolerance;s.result={submitted:a,error,tolerance,score:ok?1:0};s.phase=ok?'success':'failure';}
 sync();if(penetration()>LIMIT){const detail=[...contacts(moving,fixed,0),...contacts([wire],[...fixed,...moving,...support],0)].filter(c=>c.distance<-LIMIT);physics.free();throw Error('Initial geometry intersects: '+JSON.stringify(detail));}record();
 return {state:s,pick,move,rotate,release,turn,press,answer,reading,advance(dt){s.time+=dt;},audit:()=>({mode:'quasistatic-shape-cast',contact_gap:GAP,max_penetration:penetration(),max_recorded_penetration:s.maxPenetration,contacts:contacts(),opening:s.opening}),destroy(){physics.free();}};
}
