import RAPIER from '../../core/vendor/rapier.mjs';
import {G,FIXTURES,CONTROL_SOLIDS,insideElectrode} from './geometry.js';
import {D,TWIN_PARTS,CARRIER_PARTS,STAGE_CONTROLS} from './differential-geometry.js';

let ready;
const axes=['x','y','z'],zero={x:0,y:0,z:0},vec=a=>({x:a[0],y:a[1],z:a[2]});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const qz=a=>({x:0,y:0,z:Math.sin(a/2),w:Math.cos(a/2)});
function rotate(v,q){
 const [x,y,z]=v,tx=2*(q.y*z-q.z*y),ty=2*(q.z*x-q.x*z),tz=2*(q.x*y-q.y*x);
 return [x+q.w*tx+q.y*tz-q.z*ty,y+q.w*ty+q.z*tx-q.x*tz,z+q.w*tz+q.x*ty-q.y*tx];
}
function descriptor(p){
 if(p.type==='ball')return RAPIER.ColliderDesc.ball(p.radius);
 if(p.type==='cylinder')return RAPIER.ColliderDesc.cylinder(p.length/2,p.radius).setRotation({x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2});
 return RAPIER.ColliderDesc.cuboid(...p.size.map(x=>x/2)).setRotation(qz(p.angle??0));
}
function bounds(c){
 const p=c.translation(),q=c.rotation(),shape=c.shape;let ext;
 if(shape instanceof RAPIER.Ball)ext=[shape.radius,shape.radius,shape.radius];
 else if(shape instanceof RAPIER.Cylinder){const a=rotate([0,1,0],q);ext=a.map(v=>Math.abs(v)*shape.halfHeight+Math.sqrt(Math.max(0,1-v*v))*shape.radius);}
 else {const h=shape.halfExtents,col=[[h.x,0,0],[0,h.y,0],[0,0,h.z]].map(v=>rotate(v,q));ext=axes.map((_,i)=>col.reduce((a,v)=>a+Math.abs(v[i]),0));}
 return axes.map((k,i)=>[p[k]-ext[i],p[k]+ext[i]]);
}
const overlaps=(a,b,gap=0)=>a.every(([lo,hi],i)=>lo<=b[i][1]+gap&&hi>=b[i][0]-gap);

export async function createTwinMechanics(s){
 ready??=RAPIER.init();await ready;
 const physics=new RAPIER.World(zero),fixed=[],moving=[],tipColliders=[];
 function fixedPart(p,id=p.id){
  const body=physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...p.position));
  const c=physics.createCollider(descriptor(p),body);fixed.push({c,id,bounds:bounds(c)});
 }
 for(const f of FIXTURES)fixedPart({...f,type:'box',size:f.size.map((v,i)=>v+(['board','meter','source'].includes(f.id)&&i<2?2:0))});
 for(const f of CONTROL_SOLIDS)fixedPart(f);
 fixedPart({id:'controller',type:'box',size:[362,72,44],position:[-180,-225,20]});
 for(const f of STAGE_CONTROLS)fixedPart({...f,type:'cylinder',length:9.6});
 for(const f of FIXTURES.filter(f=>['board','meter','source'].includes(f.id)))
  for(const x of [-f.size[0]/2+12,f.size[0]/2-12])for(const y of [-f.size[1]/2+12,f.size[1]/2-12]){
   fixedPart({id:'foot',type:'cylinder',radius:7,length:6,position:[f.position[0]+x,f.position[1]+y,f.position[2]-f.size[2]/2-3]});
   fixedPart({id:'bolt',type:'cylinder',radius:2.4,length:1.3,position:[f.position[0]+x,f.position[1]+y,f.position[2]+f.size[2]/2+1]});
  }
 for(const x of [-375,15])for(const y of [-152,152]){
  fixedPart({id:'clip',type:'box',size:[16,12,2],position:[x,y,25]});
  fixedPart({id:'clip-bolt',type:'cylinder',radius:2,length:1.3,position:[x,y,26.5]});
 }
 for(let i=0;i<s.electrodes.length;i++){
  const e=s.electrodes[i],position=[G.center[0]+e.x,e.y,G.surface+8];
  fixedPart(e.kind==='disk'?{id:'electrode:'+i,type:'cylinder',radius:e.radius,length:16,position}:{id:'electrode:'+i,type:'box',size:[e.width,e.height,16],position});
  fixedPart({id:'terminal',type:'cylinder',radius:7,length:3,position:[position[0],position[1],G.surface+17]});
  fixedPart({id:'terminal',type:'cylinder',radius:5.5,length:11,position:[position[0],position[1],G.surface+23.5]});
 }
 for(const p of [[125,211,51],[285,211,51],[125,0,63],[285,0,63]])
  fixedPart({id:'terminal',type:'cylinder',radius:7,length:15,position:[p[0],p[1],p[2]+6]});
 // The two elevated guide rails are outside all permitted head travel.
 for(const x of [-402,42])fixedPart({id:'stand',type:'box',size:[14,18,150],position:[x,-178,67]});
 fixedPart({id:'x-guide',type:'box',size:[458,12,12],position:[-180,-178,148]});
 const rotor=physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
 const carrier=physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
 for(const [body,parts]of [[rotor,TWIN_PARTS],[carrier,CARRIER_PARTS]])for(const p of parts){
  const c=physics.createCollider(descriptor(p).setTranslation(...p.position),body);
  moving.push({c,id:p.id});if(p.id.startsWith('tip:'))tipColliders.push({c,id:p.id});
 }
 function sync(){
  const p={x:G.center[0]+s.stage.x,y:s.stage.y,z:G.surface+s.stage.z};
  rotor.setTranslation(p,false);carrier.setTranslation(p,false);rotor.setRotation(qz(s.stage.angle*Math.PI/180),false);
  physics.propagateModifiedBodyPositionsToColliders();
 }
 function penetration(){
  let depth=0;
  for(const a of moving){const ab=bounds(a.c);for(const b of fixed){if(!overlaps(ab,b.bounds,.003))continue;const c=a.c.contactCollider(b.c,0);if(c)depth=Math.max(depth,-c.distance);}}
  return depth;
 }
 function audit(){
  const depth=penetration();s.maxPenetration=Math.max(s.maxPenetration,depth);
  return {mode:'guided rigid twin tips; swept solids, torque-limited damped stages',contact_gap:D.contactGap,max_penetration:depth,max_recorded_penetration:s.maxPenetration,
   guide_travel:structuredClone(D.limits),tip_positions:tipColliders.map(({id,c})=>({id,...c.translation()}))};
 }
 function translate(axis,amount){
  if(Math.abs(amount)<1e-12)return 1;
  const delta=[0,0,0];delta[axes.indexOf(axis)]=amount;const v=vec(delta);let fraction=1;
  for(const a of moving){
   const ab=bounds(a.c),swept=ab.map(([lo,hi],i)=>[lo+Math.min(0,delta[i]),hi+Math.max(0,delta[i])]);
   for(const b of fixed){
    if(!overlaps(swept,b.bounds,D.contactGap))continue;
    if(ab.some(([lo,hi],i)=>(lo>=b.bounds[i][1]-.002&&delta[i]>=0)||(hi<=b.bounds[i][0]+.002&&delta[i]<=0)))continue;
    const c=a.c.contactCollider(b.c,D.contactGap*3);
    if(c&&c.distance<D.contactGap*3&&(c.normal1.x*v.x+c.normal1.y*v.y+c.normal1.z*v.z)<-1e-7)continue;
    const hit=a.c.castCollider(v,b.c,zero,D.contactGap,1,false);if(!hit)continue;
    let t=Math.max(0,hit.time_of_impact);const ap=a.c.translation(),ar=a.c.rotation(),bp=b.c.translation(),br=b.c.rotation();
    for(let k=0;k<8;k++){
     const at=vec(axes.map((key,j)=>ap[key]+delta[j]*t)),ct=a.c.shape.contactShape(at,ar,b.c.shape,bp,br,.2);if(!ct)break;
     const speed=ct.normal1.x*v.x+ct.normal1.y*v.y+ct.normal1.z*v.z;
     if(speed<1e-7||Math.abs(ct.distance-D.contactGap)<.00001)break;
     t=clamp(t+(ct.distance-D.contactGap)/speed,0,1);
    }
    fraction=Math.min(fraction,t);
   }
  }
  s.stage[axis]+=amount*fraction;sync();audit();return fraction;
 }
 function turnAngle(amount){
  const from=s.stage.angle,n=Math.max(1,Math.ceil(Math.abs(amount)/.25));let previous=from;
  for(let i=1;i<=n;i++){
   s.stage.angle=from+amount*i/n;sync();
   if(penetration()>.002){s.stage.angle=previous;sync();audit();return false;}
   previous=s.stage.angle;
  }
  audit();return true;
 }
 function contacts(){
  return tipColliders.map(({c,id})=>{
   const p=c.translation(),x=p.x-G.center[0],y=p.y;
   for(const f of fixed.filter(f=>f.id.startsWith('electrode:'))){
    const hit=c.contactCollider(f.c,D.contactTolerance);
    if(hit&&hit.distance<=D.contactTolerance)return {id,kind:'electrode',electrode:Number(f.id.split(':')[1]),x:hit.point2.x-G.center[0],y:hit.point2.y};
   }
   if(Math.abs(p.z-D.tipRadius-G.surface)>D.contactTolerance||Math.abs(x)>G.width/2||Math.abs(y)>G.height/2||s.electrodes.some(e=>insideElectrode(e,x,y)))return null;
   return {id,kind:'sheet',x,y};
  });
 }
 sync();if(audit().max_penetration>.002){physics.free();throw Error('Initial twin probe intersects a solid');}
 return {translate,turnAngle,contacts,audit,destroy:()=>physics.free()};
}
