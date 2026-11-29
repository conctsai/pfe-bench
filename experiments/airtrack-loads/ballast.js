import RAPIER from '../../core/vendor/rapier.mjs';
import {hangerPoint} from '../airtrack/geometry.js';
import {DOCK_X,DOCK_TOLERANCE,HANGER,TRAY_SOLIDS,COMMON_SOLIDS,PLATE_SECTIONS,plateVertices,WEIGHT} from './geometry.js';

const SKIN=.000002;
const zero={x:0,y:0,z:0},radians=Math.PI/180;
const zAxis={x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2};
const metres=p=>({x:p[0]/1000,y:p[1]/1000,z:p[2]/1000});

export function makeBallast(world,s,benchTargets){
 const cabinet={size:[s.instrument.timer==='dual'?244:205,102,118],pos:[440,-210,155],tag:'timer'};
 const load=s.ballast,staticTargets=[...COMMON_SOLIDS,...TRAY_SOLIDS,cabinet].map(f=>{
  const c=world.createCollider(RAPIER.ColliderDesc.cuboid(...f.size.map(v=>v/2000)).setTranslation(...f.pos.map(v=>v/1000)));
  return {c,tag:f.tag??'tray',p:f.pos,h:f.size.map(v=>v/2)};
 });
 const parts=new Map();
 for(const w of load.weights){
  parts.set(w.id,PLATE_SECTIONS.map(poly=>{
   const vertices=new Float32Array(plateVertices(poly,w.height).flat().map(v=>v/1000));
   return world.createCollider(RAPIER.ColliderDesc.convexHull(vertices));
  }));
 }
 function cylindrical(radius,half,tag){
  return {c:world.createCollider(RAPIER.ColliderDesc.cylinder(half/1000,radius/1000).setRotation(zAxis)),tag,
   p:null,h:[radius,radius,half]};
 }
 const base=cylindrical(HANGER.radius,HANGER.baseHeight/2,'hanger-base');
 const stem=cylindrical(HANGER.stemRadius,(HANGER.stemTop-HANGER.baseTop)/2,'hanger-stem');
 const eye=cylindrical(3.3,2,'hanger-eye');
 const rope=cylindrical(.6,1,'rope');
 let last=null;
 function syncWeight(w){
  const q={x:0,y:0,z:Math.sin(w.yaw/2),w:Math.cos(w.yaw/2)},p=metres(w.position);
  for(const c of parts.get(w.id)){c.setTranslation(p);c.setRotation(q);}
 }
 function sync(){
  const hp=hangerPoint(s),key=hp.join('/');
  if(key!==last){
   last=key;
   base.p=[hp[0],hp[1],hp[2]+HANGER.baseTop-HANGER.baseHeight/2];
   stem.p=[hp[0],hp[1],hp[2]+(HANGER.stemTop+HANGER.baseTop)/2];
   eye.p=[hp[0],hp[1],hp[2]+24];
   const top=280+Math.sin(s.slope*radians)*500,bottom=hp[2]+26;
   rope.h[2]=Math.max(1,(top-bottom)/2);
   rope.p=[hp[0],hp[1],bottom+rope.h[2]];
   rope.c.setShape(new RAPIER.Cylinder(rope.h[2]/1000,.0006));
   for(const t of [base,stem,eye,rope])t.c.setTranslation(metres(t.p));
   for(const w of load.weights)if(w.seat){
    w.position=w.seat.map((v,i)=>v+hp[i]);
    syncWeight(w);
   }
  }
 }
 function targets(w,delta){
  const radius=WEIGHT.outer+.02,h=[radius,radius,w.height/2+.02];
  const overlaps=t=>!t.p||t.p.every((p,i)=>{
   const v=w.position[i],d=delta[i];
   return v+Math.min(0,d)-h[i]<=p+t.h[i]&&v+Math.max(0,d)+h[i]>=p-t.h[i];
  });
  const other=load.weights.filter(v=>v!==w).flatMap(v=>{
   const box={p:v.position,h:[WEIGHT.outer,WEIGHT.outer,v.height/2]};
   if(!overlaps(box))return [];
   return parts.get(v.id).map(c=>({...box,c,tag:v.seat?'loaded-weight':'loose-weight'}));
  });
  return [...staticTargets,base,stem,eye,rope].filter(overlaps).concat(other,benchTargets(w,delta));
 }
 function swept(w,delta){
  if(Math.hypot(...delta)<1e-10)return {fraction:1,target:null};
  const v=metres(delta),speed=Math.hypot(v.x,v.y,v.z);
  let fraction=1,target=null;
  const ts=targets(w,delta).filter(t=>{
   // A horizontal translation cannot intersect a solid on a separate
   // vertical layer. Keep the skin from blocking a supported plate sideways.
   if(delta[2]!==0||!t.p)return true;
   return Math.abs(w.position[2]-t.p[2])<w.height/2+t.h[2];
  });
  const cos=Math.cos(w.yaw),sin=Math.sin(w.yaw);
  for(const [i,c] of parts.get(w.id).entries()){
   const vertices=PLATE_SECTIONS[i].map(([x,y])=>[w.position[0]+cos*x-sin*y,w.position[1]+sin*x+cos*y]);
   const low=[0,1].map(k=>Math.min(...vertices.map(p=>p[k]))+Math.min(0,delta[k]));
   const high=[0,1].map(k=>Math.max(...vertices.map(p=>p[k]))+Math.max(0,delta[k]));
   for(const t of ts){
    // In particular, a mast going through the open slot is separated
    // from both narrow prism sides before invoking the shape cast.
    if(t.p&&[0,1].some(k=>low[k]>t.p[k]+t.h[k]+.003||high[k]<t.p[k]-t.h[k]-.003))continue;
    const touch=c.contactCollider(t.c,SKIN*1.2);
    if(touch&&touch.normal1.x*v.x+touch.normal1.y*v.y+touch.normal1.z*v.z<=1e-6*speed)continue;
    const hit=c.castCollider(v,t.c,zero,SKIN,fraction,false);
    if(hit&&hit.time_of_impact>=0&&hit.time_of_impact<fraction){
     fraction=hit.time_of_impact;
     target=t;
    }
   }
  }
  w.position=w.position.map((p,i)=>p+delta[i]*fraction);
  syncWeight(w);
  return {fraction,target};
 }
 function contacts(w,ts,padding){
  const out=[];
  for(const c of parts.get(w.id))for(const t of ts){
   const contact=c.contactCollider(t.c,padding);
   if(contact)out.push({tag:t.tag,...contact});
  }
  return out;
 }
 function recomputeLoad(){
  s.hangingMass=load.baseMass+load.weights.reduce((sum,w)=>sum+(w.seat?w.mass:0),0);
 }
 const selected=()=>load.weights.find(w=>w.id===s.held);
 function pick(id){
  const w=load.weights.find(v=>v.id===id);
  if(!w)return false;
  if(w.seat&&!load.braked)return true;
  if(w.seat)for(const other of load.weights){
   if(other.seat&&other.position[2]>w.position[2]){
    other.seat=null;other.resting=false;other.velocity=0;
   }
  }
  w.seat=null;w.resting=false;w.velocity=0;
  recomputeLoad();
  s.held=id;
  return true;
 }
 function move(delta){
  const w=selected();
  if(!w)return false;
  swept(w,delta);
  return true;
 }
 function rotate(roll){
  const w=selected();
  if(!w)return false;
  const steps=Math.max(1,Math.ceil(Math.abs(roll)));
  const ts=targets(w,[0,0,0]);
  for(let i=0;i<steps;i++){
   const before=w.yaw;
   w.yaw+=roll*radians/steps;
   syncWeight(w);
   if(contacts(w,ts,0).some(c=>c.distance<-.0000005)){w.yaw=before;syncWeight(w);break;}
  }
  return true;
 }
 function brake(){
  if(load.braked){load.braked=false;return;}
  if(Math.abs(s.x-DOCK_X)<=DOCK_TOLERANCE&&Math.abs(s.v)<.01){
   load.braked=true;
   s.v=0;
  }
 }
 function advance(dt){
  for(const w of load.weights){
   if(w.seat||w.resting||s.held===w.id)continue;
   const distance=(w.velocity*dt-.5*s.gravity*dt*dt)*1000;
   w.velocity-=s.gravity*dt;
   const h=swept(w,[0,0,distance]);
   if(h.fraction>=1-1e-8)continue;
   w.velocity=0;
   const support=contacts(w,targets(w,[0,0,0]),SKIN*1.8).filter(c=>c.normal1.z<-.75);
   if(!support.length)continue;
   const hp=hangerPoint(s),seat=w.position.map((p,i)=>p-hp[i]);
   if(support.some(c=>c.tag==='hanger-base'||c.tag==='loaded-weight')&&Math.hypot(seat[0],seat[1])<HANGER.radius-2){
    // Real contact fixes the load height; no coordinate snapping.
    w.seat=seat;
    recomputeLoad();
   }else if(support.some(c=>!['hanger-base','loaded-weight','hanger-stem','rope','hanger-eye'].includes(c.tag))){
    w.resting=true;
   }
  }
 }
 function audit(){
  let max=0;
  for(const w of load.weights)for(const hit of contacts(w,targets(w,[0,0,0]),0))max=Math.max(max,-hit.distance*1000);
  return max;
 }
 sync();
 for(const w of load.weights)syncWeight(w);
 recomputeLoad();
 function obstacles(){
  return load.weights.filter(w=>!w.seat&&w.position[0]<975&&Math.abs(w.position[1])<72)
   .flatMap(w=>parts.get(w.id).map(c=>({c})));
 }
 return {sync,pick,move,rotate,brake,advance,audit,obstacles};
}
