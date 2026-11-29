// Collision-driven quasistatic handling. Millimetres throughout.
// slide() sees collider poses, never a diameter, bore width, or answer.
import {jawOutline,SUPPORT} from './mechanical.js';
import {knife,insideJaw} from './knife.js';
import {instrument,SLIDER_FRAME,FIXED_NECK,FIXED_UPPER_LINK,DIGITAL_HOUSING,backParts} from './instruments.js';
import {quaternion,axis} from './geometry.js';
import {specimenMesh} from './specimen_mesh.js';
import RAPIER from './vendor/rapier.mjs';
let initialized;
export const CONTACT_GAP=.001, PENETRATION_LIMIT=.002;
const zero={x:0,y:0,z:0},clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const vec=a=>({x:a[0],y:a[1],z:a[2]});
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const keys=['x','y','z'];
function transform(v,q,p){
 const [x,y,z]=v,tx=2*(q.y*z-q.z*y),ty=2*(q.z*x-q.x*z),tz=2*(q.x*y-q.y*x);
 return [p.x+x+q.w*tx+q.y*tz-q.z*ty,p.y+y+q.w*ty+q.z*tx-q.x*tz,p.z+z+q.w*tz+q.x*ty-q.y*tx];
}
function updateBounds(o){
 const p=o.c.translation(),q=o.c.rotation(),vs=o.vertices.map(v=>transform(v,q,p));
 o.bounds=[0,1,2].map(j=>[Math.min(...vs.map(v=>v[j])),Math.max(...vs.map(v=>v[j]))]);
}
function overlap(a,b,pad=0){return a.every(([lo,hi],j)=>lo<=b[j][1]+pad&&hi>=b[j][0]-pad);}
function swept(a,d){return a.map(([lo,hi],j)=>[lo+Math.min(0,d[j]),hi+Math.max(0,d[j])]);}
export async function engine(params,{insideJawGeometry=insideJaw,knifeGeometry=knife,presence={instrument:true,specimen:true}}={}){
 initialized??=RAPIER.init();await initialized;
 const spec=instrument(params);
 const world=new RAPIER.World({x:0,y:0,z:-9810});world.timestep=1/240;
 const fixed=[],moving=[],tube=[];let ticks=0,currentOpening=null,lastMotion=null;
 const available={instrument:presence.instrument!==false,specimen:presence.specimen!==false};
 const active=o=>o.tag==='specimen'?available.specimen:['table','stand','support'].includes(o.tag)||available.instrument;
 const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
 function add(vertices,pos,tag,slider=false,shape=null){
  const b=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...pos));
  const c=world.createCollider(shape??RAPIER.ColliderDesc.convexHull(new Float32Array(vertices.flat())),b);
  const o={b,c,vertices,tag,base:pos};fixed.push(o);if(slider)moving.push(o);updateBounds(o);return o;
 }
 function box(size,pos,tag,slider=false){
  const v=[-1,1].flatMap(x=>[-1,1].flatMap(y=>[-1,1].map(z=>[x*size[0]/2,y*size[1]/2,z*size[2]/2])));
  return add(v,pos,tag,slider,RAPIER.ColliderDesc.cuboid(...size.map(v=>v/2)));
 }
 box([700,480,12],[90,25,-96],'table');
 for(const x of [-18,spec.range+68])box([7,13,88],[x,5,-46],'stand');
 box([spec.range+71,10,4],[(spec.range+55)/2,5,-2.03],'beam');
 box(FIXED_NECK.size,FIXED_NECK.position,'neck');box(FIXED_UPPER_LINK.size,FIXED_UPPER_LINK.position,'neck');
 for(const part of SLIDER_FRAME)box(part.size,part.position,'carriage',true);
 for(const [size,pos] of [[[14,8,4],[20,22,1]],[[6,5,2],[10,-6,1]],[[9,2,3],[10,-8,1]],[[10,10,4],[10,-8,5]]])box(size,pos,'carriage',true);
 if(spec.kind==='digital')box(DIGITAL_HOUSING.size,DIGITAL_HOUSING.position,'display',true);
 for(const sign of [1,-1]){
  const side=sign===1?'fixed':'moving',slider=sign<0;
  const inside=insideJawGeometry(sign);
  box(inside.rootSize,inside.rootPosition,'shank-'+side,slider);
  for(const part of backParts(sign))box(part.size,part.position,'back-'+side,slider);
  add([-4,2].flatMap(z=>jawOutline(sign).map(([x,y])=>[x,y,z])),[0,0,0],'outer-'+side,slider);
  add(knifeGeometry(sign).points,[0,0,0],'inner-'+side,slider);
  add([inside.profileZ-inside.profileDepth/2,inside.profileZ+inside.profileDepth/2].flatMap(z=>inside.profile.map(([x,y])=>[x,y,z])),[0,0,0],'shank-'+side,slider);
  for(const brace of inside.braces)box(brace.size,brace.position,'shank-'+side,slider);
 }
 const support=box([SUPPORT.width,SUPPORT.height,2],[SUPPORT.x,SUPPORT.y,-86],'support');
 const mesh=specimenMesh(params);
 for(const vertices of mesh.sectors){
  const c=world.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(vertices.flat())),body);
  const o={b:body,c,vertices,tag:'specimen'};tube.push(o);updateBounds(o);
 }
 const movingSet=new Set(moving),stationary=fixed.filter(o=>!movingSet.has(o));
 // Joint self-contact is excluded; workbench/support can obstruct slider travel.
 const slideObstacles=stationary;
 const fixedInside=stationary;
 const movingInside=moving;
 function assemblyContacts(){
  const out=[];for(const a of movingInside)for(const b of fixedInside){
   if(!active(a)||!active(b)||!overlap(a.bounds,b.bounds))continue;
   const c=a.c.contactCollider(b.c,0);if(c&&c.distance<-.00001)out.push({from:a.tag,to:b.tag,distance:c.distance,at:[a.base,b.base]});
  }return out;
 }
 function jawPenetration(){return Math.max(0,...assemblyContacts().map(c=>-c.distance));}
 function sliderSweep(d){
  const object=sweep(moving,tube,d);
  const jaws=sweep(moving,slideObstacles,d,0);
  return jaws.fraction<object.fraction?jaws:object;
 }
 function sync(p,opening){
  const q=quaternion(p);body.setTranslation(vec([p.x,p.y,p.z]),false);body.setRotation({x:q[0],y:q[1],z:q[2],w:q[3]},false);
  for(const o of moving)o.b.setTranslation(vec([o.base[0]+opening,o.base[1],o.base[2]]),false);
  world.propagateModifiedBodyPositionsToColliders();
  for(const o of [...tube,...moving])updateBounds(o);currentOpening=opening;
 }
 function sweep(parts,targets,d,gap=CONTACT_GAP){
  const velocity=vec(d);if(Math.hypot(...d)<1e-10)return {fraction:1,hit:null};
  let fraction=1,hit=null;
  for(const a of parts){if(!active(a))continue;const bounds=swept(a.bounds,d);
   for(const b of targets){
    if(!active(b))continue;
    if(!overlap(bounds,b.bounds,CONTACT_GAP*2))continue;
    // An unchanged separating AABB axis proves that tangential travel cannot
    // enter the other solid. Avoid GJK's near-coplanar false hits on a platen.
    if(d.some((v,j)=>Math.abs(v)<1e-12&&(a.bounds[j][0]>=b.bounds[j][1]-PENETRATION_LIMIT||a.bounds[j][1]<=b.bounds[j][0]+PENETRATION_LIMIT)))continue;
    // Tangential and separating contacts must not block sliding.
    const contact=a.c.contactCollider(b.c,CONTACT_GAP*3);
    if(contact&&contact.distance<=CONTACT_GAP*3&&dot(contact.normal1,velocity)<=Math.hypot(...d)*.002)continue;
    const cast=a.c.castCollider(velocity,b.c,zero,gap,1,false);
    if(cast&&cast.time_of_impact>=0){
     // Casts are conservative on narrow convex sectors. Refine their witness
     // distance with Rapier contact queries, not with a diameter formula.
     let t=cast.time_of_impact;const ap=a.c.translation(),ar=a.c.rotation(),bp=b.c.translation(),br=b.c.rotation();
     for(let i=0;i<6;i++){
      const at={x:ap.x+d[0]*t,y:ap.y+d[1]*t,z:ap.z+d[2]*t};
      const c=a.c.shape.contactShape(at,ar,b.c.shape,bp,br,.05);
      if(!c)break;const speed=dot(c.normal1,velocity);
      if(speed<1e-7||Math.abs(c.distance-gap)<.00002)break;
      t=clamp(t+(c.distance-gap)/speed,0,1);
     }
     if(t<fraction){fraction=t;hit={from:a.tag,to:b.tag};}
    }
   }
  }
  return {fraction,hit};
 }
 function contacts(maxDistance=.006){
  const out=[];
  for(const f of fixed)for(const c of tube){
   if(!active(f)||!active(c))continue;
   if(!overlap(c.bounds,f.bounds,maxDistance))continue;
   const v=c.c.contactCollider(f.c,maxDistance);
   if(v&&v.distance<=maxDistance){
    const bound=Math.min(...c.bounds.map(([lo,hi],j)=>Math.min(hi-f.bounds[j][0],f.bounds[j][1]-lo)));
    out.push({part:f.tag,distance:v.distance<0?Math.max(v.distance,-Math.max(0,bound)):v.distance,point:v.point2,normal:v.normal2});
   }
  }
  return out;
 }
 function penetration(){return Math.max(0,...contacts(0).map(c=>-c.distance));}
 function move(p,target,opening){
  sync(p,opening);
  const turn=Math.max(...['pitch','yaw','roll'].map(k=>Math.abs(target[k]-p[k])));
  if(turn<1e-9){
   const d=keys.map(k=>target[k]-p[k]),cast=sweep(tube,fixed,d);
   const next={...p,...Object.fromEntries(keys.map((k,i)=>[k,p[k]+d[i]*cast.fraction]))};sync(next,opening);
   lastMotion={kind:'specimen_translation',...cast};return next;
  }
  let last={...p};const n=Math.max(1,Math.ceil(turn/.5));
  for(let i=1;i<=n;i++){
   const next=Object.fromEntries(Object.keys(p).map(k=>[k,p[k]+(target[k]-p[k])*i/n]));sync(next,opening);
   if(penetration()>PENETRATION_LIMIT){
    let lo=0,hi=1;for(let j=0;j<16;j++){
     const t=(lo+hi)/2,mid=Object.fromEntries(Object.keys(p).map(k=>[k,last[k]+(next[k]-last[k])*t]));sync(mid,opening);
     if(penetration()>PENETRATION_LIMIT)hi=t;else lo=t;
    }
    const stop=Object.fromEntries(Object.keys(p).map(k=>[k,last[k]+(next[k]-last[k])*lo]));sync(stop,opening);return stop;
   }last=next;
  }return last;
 }
 function slide(p,opening,requested){
  sync(p,opening);const delta=clamp(opening+requested,0,spec.range)-opening;
  const first=sliderSweep([delta,0,0]);
  let moved=delta*first.fraction,q=opening+moved,next={...p};sync(next,q);
  const remainder=delta-moved;let transmitted=null;
  if(first.hit?.to==='specimen'&&Math.abs(remainder)>1e-8){
   // Actual collision transmits translation; no analytical seat_x or bore size.
   const cylinder=sweep(tube,stationary,[remainder,0,0]);
   const assembly=sweep(moving,slideObstacles,[remainder,0,0],0);
   const jaws=sweep(movingInside,fixedInside,[remainder,0,0],0);
   const fraction=Math.min(cylinder.fraction,assembly.fraction,jaws.fraction),travel=remainder*fraction;
   next.x+=travel;q+=travel;sync(next,q);transmitted={travel,hit:cylinder.hit??assembly.hit};
  }
  // Resolve numerical noise at the physical zero hard-stop, never at a specimen dimension.
  if(q<.0001){sync(next,0);if(jawPenetration()<.0001&&penetration()<.0001)q=0;else sync(next,q);}
  lastMotion={kind:'slider',requested,travel:q-opening,first_hit:first.hit,transmitted};
  return {pose:next,opening:q};
 }
 function measurement(p,opening){
  if(!available.instrument||!available.specimen)return null;
  const cs=contacts(),tags=new Set(cs.map(c=>c.part));let kind;
  if(tags.has('inner-fixed')&&tags.has('inner-moving'))kind='inner';
  else if(tags.has('outer-fixed')&&tags.has('outer-moving'))kind='outer';
  else return null;
  const a=axis(p),key=kind==='inner'?'d':Math.abs(a[0])>.70710678?'H':'D';
  return {mode:key==='H'?'height':kind,key,contact:opening,samplePose:{...p},position:JSON.stringify(['x','y','z','pitch','yaw','roll'].map(k=>Math.round(p[k]*1e4)/1e4)),offset_mm:kind==='inner'?Math.abs(p.z):0,tilt_deg:Math.acos(clamp(Math.abs(key==='H'?a[0]:kind==='inner'?a[1]:Math.sqrt(1-a[0]*a[0])),0,1))*180/Math.PI,source:'rapier-bilateral-contact'};
 }
 function setSupport(z){support.b.setTranslation({x:SUPPORT.x,y:SUPPORT.y,z:z-1},false);world.propagateModifiedBodyPositionsToColliders();updateBounds(support);}
 function liftSupport(p,opening,top,target){
  sync(p,opening);setSupport(top);const delta=target-top;
  const resting=contacts(.01).some(c=>c.part==='support');
  if(delta<0){setSupport(target);const pose=resting?move(p,{...p,z:p.z+delta},opening):p;return {pose,supportTop:target};}
  const instrumentStop=sweep([support],fixed.filter(o=>o!==support),[0,0,delta]);
  const first=sweep([support],tube,[0,0,delta]),travel=delta*Math.min(first.fraction,instrumentStop.fraction);
  let z=top+travel,next={...p};setSupport(z);
  if(first.hit&&first.fraction<=instrumentStop.fraction){
   const rest=delta*instrumentStop.fraction-travel,cast=sweep(tube,fixed.filter(o=>o!==support),[0,0,rest]);
   next.z+=rest*cast.fraction;z+=rest*cast.fraction;sync(next,opening);setSupport(z);
  }
  return {pose:next,supportTop:z};
 }
 return {move,slide,sync,measurement,contacts,penetration,jawPenetration,assemblyContacts,liftSupport,setSupport,
  setPresence(p){available.instrument=p.instrument!==false;available.specimen=p.specimen!==false;},
  transportShapes(){return fixed.filter(active).map(o=>({tag:o.tag,position:o.bounds.map(([a,b])=>(a+b)/2),size:o.bounds.map(([a,b])=>b-a)}));},
  step(){ticks++;},
  snapshot(){return {ticks,timestep:1/240,mode:'quasistatic-shape-cast',contact_gap:CONTACT_GAP,penetration_limit:PENETRATION_LIMIT,proxy:{...body.translation()},quaternion:{...body.rotation()},slider_position:currentOpening,max_penetration:Math.max(penetration(),jawPenetration()),max_jaw_penetration:jawPenetration(),contacts:contacts(),last_motion:lastMotion,specimen_segments:mesh.segments};},
  destroy(){world.free();}
 };
}
