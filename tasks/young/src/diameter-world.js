import RAPIER from '../../core/vendor/rapier.mjs';
import {number} from '../shared/validate.js';
import {clamp} from '../optics/physics.js';
import {stationOrigin,PITCH,RANGE,X_TRAVEL,Y_TRAVEL,X_PITCH,Y_PITCH,GAP,LIMIT,boxVertices,micrometerSolids} from './diameter-geometry.js';
import {readMicrometer} from './diameter-reading.js';
const zero={x:0,y:0,z:0},vec=a=>({x:a[0],y:a[1],z:a[2]}),xyz=['x','y','z'];
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const overlaps=(a,b,pad=0)=>a.every(([lo,hi],i)=>lo<=b[i][1]+pad&&hi>=b[i][0]-pad);
export function micrometerState(s,initial){
 // Independent setup specifications; never consume Young's target RNG.
 return {zeroError:number(initial.micrometerZeroError??.02,-.1,.1,'micrometerZeroError'),
  opening:number(initial.micrometerOpening??6,0,25,'micrometerOpening'),
  x:number(initial.micrometerX??0,0,X_TRAVEL,'micrometerX'),
  y:number(initial.micrometerY??0,0,Y_TRAVEL,'micrometerY'),
  locked:false,ratchetAngle:0,maxPenetration:0,evidence:[]};
}
// Rigid, quasistatic micrometer and guided carriage. The specimen is NOT a
// station-owned body: contact queries reuse the Young rig's existing wire.
export function createDiameterStation(s,physics,outside,colliderBounds){
 const m=s.micrometer,O=stationOrigin(s),spec=micrometerSolids(),base=[],carrier=[],fixed=[],moving=[];
 let external=[],lastX,lastY,lastOpening;
 function add(p,list){
  let desc,vertices;
  if(p.type==='box'){vertices=boxVertices(p.size);desc=RAPIER.ColliderDesc.cuboid(...p.size.map(v=>v/2));}
  else if(p.type==='cylinder'){
   vertices=[-p.length/2,p.length/2].flatMap(v=>Array.from({length:128},(_,i)=>{const a=i*Math.PI/64,u=p.r*Math.cos(a),w=p.r*Math.sin(a);return p.axis==='x'?[v,u,w]:p.axis==='z'?[u,w,v]:[u,v,w];}));
   desc=RAPIER.ColliderDesc.cylinder(p.length/2,p.r);
   if(p.axis==='x')desc.setRotation({x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2});
   if(p.axis==='z')desc.setRotation({x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2});
  }else{vertices=p.vertices;desc=RAPIER.ColliderDesc.convexHull(new Float32Array(vertices.flat()));}
  const b=physics.createRigidBody(RAPIER.RigidBodyDesc.fixed());let c;
  try{c=physics.createCollider(desc.setFriction(.65).setCollisionGroups((32<<16)|4),b);}catch(error){throw Error('Micrometer collider '+p.tag+' '+JSON.stringify({size:p.size,r:p.r,length:p.length,axis:p.axis})+': '+error.message);}
  const o={...p,b,c,vertices,id:'micrometer:'+p.tag};list.push(o);return o;
 }
 for(const [name,list]of Object.entries({base,carrier,fixed,moving}))for(const p of spec[name])add(p,list);
 const all=[...base,...carrier,...fixed,...moving],gauge=[...fixed,...moving];
 const wire=outside().find(o=>o.id==='wire:envelope');if(!wire)throw Error('Micrometer requires the original mounted Young wire');
 function place(parts,dx,dy){for(const o of parts){const p=o.pos??[0,0,0];o.b.setTranslation(vec(O.map((v,i)=>v+p[i]+(i===0?dx+(o.calibrated?m.zeroError:0):i===1?dy:0))),false);}}
 function sync(){
  if(lastX===undefined)place(base,0,0);
  if(lastY!==m.y)place(carrier,0,m.y);
  if(lastX!==m.x||lastY!==m.y)place(fixed,m.x,m.y);
  if(lastX!==m.x||lastY!==m.y||lastOpening!==m.opening)place(moving,m.x+m.opening,m.y);
  physics.propagateModifiedBodyPositionsToColliders();
  if(lastX===undefined)for(const o of base)o.bounds=colliderBounds(o.c);
  if(lastY!==m.y)for(const o of carrier)o.bounds=colliderBounds(o.c);
  if(lastX!==m.x||lastY!==m.y)for(const o of fixed)o.bounds=colliderBounds(o.c);
  if(lastX!==m.x||lastY!==m.y||lastOpening!==m.opening)for(const o of moving)o.bounds=colliderBounds(o.c);
  lastX=m.x;lastY=m.y;lastOpening=m.opening;
 }
 function refresh(){external=outside().map(o=>({c:o.c,tag:o.id,bounds:colliderBounds(o.c)}));}
 function facePair(a,b){
  if(a.tag==='spindle'&&b.tag==='anvil')return {gap:a.bounds[0][0]-b.bounds[0][1],closingSign:-1};
  if(!['anvil','spindle'].includes(a.tag)||b.c!==wire.c)return null;
  const p=a.c.translation(),q=b.c.translation();
  // Tangency is within the finite circular face, on the continuous vertical
  // wire. Bounds are actual collider support planes, not s.diameter values.
  if(Math.abs(p.y-q.y)>a.r-.01||p.z<b.bounds[2][0]||p.z>b.bounds[2][1])return null;
  if(a.tag==='anvil'&&q.x>=a.bounds[0][1])return {gap:b.bounds[0][0]-a.bounds[0][1],closingSign:1};
  if(a.tag==='spindle'&&q.x<=a.bounds[0][0])return {gap:a.bounds[0][0]-b.bounds[0][1],closingSign:-1};
  return null;
 }
 function contacts(parts,targets,margin=.002){const out=[];for(const a of parts)for(const b of targets){
  if(!overlaps(a.bounds,b.bounds,margin))continue;
  const exact=facePair(a,b),distance=exact?.gap??a.c.contactCollider(b.c,margin)?.distance;
  if(distance!==undefined&&distance<=margin){const bound=Math.min(...a.bounds.map(([lo,hi],i)=>Math.min(hi,b.bounds[i][1])-Math.max(lo,b.bounds[i][0])));out.push({from:a.tag,to:b.tag,distance:distance<0?-Math.max(0,Math.min(-distance,bound)):distance});}
 }return out;}
 const xStops=carrier.filter(o=>o.tag==='x-stop'),yStops=base.filter(o=>o.tag==='y-stop');
 function allContacts(){return [...contacts(gauge,external),...contacts(carrier,external),...contacts(base,external),...contacts(moving,fixed),...contacts(fixed.filter(o=>o.tag==='x-carriage'),xStops),...contacts(carrier.filter(o=>o.tag==='y-carrier'),yStops)];}
 function penetration(){return Math.max(0,...allContacts().map(c=>-c.distance));}
 function audit(){refresh();const cs=allContacts(),depth=Math.max(0,...cs.map(c=>-c.distance));m.maxPenetration=Math.max(m.maxPenetration,depth);return {model:'in-situ original-wire contact; swept XY carriage; 0.5 mm/rev screw',specimen:'original mounted wire:envelope',max_penetration:depth,max_recorded_penetration:m.maxPenetration,contacts:cs,opening:m.opening,carriage:{x:m.x,y:m.y},last_stop:m.lastStop??null};}
 function record(){const a=audit();m.evidence.push({step:s.action_index,opening:m.opening,reading:readMicrometer(m),contacts:a.contacts,carriage:{x:m.x,y:m.y}});if(m.evidence.length>500)m.evidence.shift();}
 function sweep(parts,targets,d){
  if(Math.hypot(...d)<1e-10)return {fraction:1,hit:null};const velocity=vec(d);let fraction=1,hit=null;
  for(const a of parts){const swept=a.bounds.map(([lo,hi],i)=>[lo+Math.min(0,d[i]),hi+Math.max(0,d[i])]);for(const b of targets){
   if(!overlaps(swept,b.bounds,GAP*3))continue;
   const flat=facePair(a,b);
   if(flat&&d[1]===0&&d[2]===0){const speed=flat.closingSign*d[0];if(speed<=0)continue;const t=clamp((flat.gap-GAP)/speed,0,1);if(t<fraction){fraction=t;hit={from:a.tag,to:b.tag};}continue;}
   const ct=a.c.contactCollider(b.c,GAP*3);if(ct&&ct.distance<=GAP*3&&dot(ct.normal1,velocity)<=Math.hypot(...d)*.002)continue;
   const cast=a.c.castCollider(velocity,b.c,zero,GAP,1,false);if(!cast||cast.time_of_impact<0)continue;
   let t=cast.time_of_impact;const ap=a.c.translation(),ar=a.c.rotation(),bp=b.c.translation(),br=b.c.rotation();
   for(let i=0;i<8;i++){const at=vec(xyz.map((k,j)=>ap[k]+d[j]*t)),c=a.c.shape.contactShape(at,ar,b.c.shape,bp,br,.05);if(!c)break;const speed=dot(c.normal1,velocity);if(speed<1e-7||Math.abs(c.distance-GAP)<.00002)break;t=clamp(t+(c.distance-GAP)/speed,0,1);}
   if(t<fraction){fraction=t;hit={from:a.tag,to:b.tag};}
  }}return {fraction,hit};
 }
 function constrainedChange(apply){
  // Refine endpoints against actual contacts, retaining the independent
  // sub-micrometre penetration check for thin-cylinder EPA degeneracies.
  const allowed=Math.max(.00008,penetration());apply(1);sync();
  if(penetration()>allowed){let lo=0,hi=1;for(let i=0;i<24;i++){const t=(lo+hi)/2;apply(t);sync();if(penetration()>allowed)hi=t;else lo=t;}apply(lo);sync();return lo;}return 1;
 }
 function slide(delta){
  if(m.locked)return;delta=clamp(m.opening+delta,-.5,RANGE)-m.opening;
  const stop=sweep(moving,[...fixed,...external],[delta,0,0]),opening=m.opening;
  constrainedChange(t=>{m.opening=opening+delta*stop.fraction*t;});m.lastStop=stop.hit;
 }
 function carriage(key,delta){
  const start=m[key],max=key==='x'?X_TRAVEL:Y_TRAVEL;delta=clamp(start+delta,0,max)-start;
  const parts=key==='x'?gauge:[...gauge,...carrier],targets=key==='x'?[...external,...xStops]:[...external,...yStops],d=key==='x'?[delta,0,0]:[0,delta,0],stop=sweep(parts,targets,d);
  constrainedChange(t=>{m[key]=start+delta*stop.fraction*t;});m.lastStop=stop.hit;
 }
 function turn(id,turns){
  refresh();if(id==='micrometer:cross')carriage('x',turns*X_PITCH);else if(id==='micrometer:traverse')carriage('y',turns*Y_PITCH);
  else if(id==='micrometer:lock')m.locked=turns>0;
  else if(id==='micrometer:thimble'||id==='micrometer:ratchet'){slide(-turns*PITCH);if(id==='micrometer:ratchet'&&!m.locked)m.ratchetAngle-=turns*2*Math.PI;}
  record();
 }
 sync();const initial=audit();if(initial.max_penetration>LIMIT)throw Error('Micrometer initial solids intersect '+JSON.stringify(initial));record();
 return {turn,audit,colliders:all,wire,spindle:moving[0],anvil:fixed.find(o=>o.tag==='anvil')};
}
