import RAPIER from '../../core/vendor/rapier.mjs';
import {RAIL} from './world.js';
import {MOUNT,mountClearances} from './geometry.js';
import {clamp,effectiveFocalLength} from './physics.js';
import {configureLens,isFixed,travel,scaleOffset,quantize,stampedCalibration} from './lens-design.js';
import {createDesignObserver} from './lens-rays.js';

export function designCarrier(s,id){
 if(id==='source'&&s.instrument.design==='autocollimation')return {size:[100,82,16],offset:17};
 if(id==='source'&&s.instrument.design==='collimated')return {size:[266,82,16],offset:100};
 return {size:RAIL.carrier,offset:0};
}
export function readScale(s,id){return quantize(s.devices[id].x+scaleOffset(id));}
export function measuredPlanes(s){
 const C=readScale(s,'lens'),calibration=stampedCalibration(s.glass);
 return {C,...Object.fromEntries(Object.entries(calibration).map(([id,offset])=>[id,quantize(C+offset,.01)]))};
}
let initialized;
export async function createDesignWorld(config){
 const s=configureLens(config);initialized??=RAPIER.init();await initialized;
 const engine=new RAPIER.World({x:0,y:0,z:0}),bodies={},colliders={};
 for(const d of Object.values(s.devices)){
  const g=designCarrier(s,d.id),[lo,hi]=travel(s,d.id);
  if(d.x<lo||d.x>hi){engine.free();throw Error('Initial carrier beyond physical stops');}
  const desc=isFixed(s,d.id)?RAPIER.RigidBodyDesc.fixed():RAPIER.RigidBodyDesc.kinematicPositionBased();
  bodies[d.id]=engine.createRigidBody(desc.setTranslation(d.x+g.offset,0,34));
  colliders[d.id]=engine.createCollider(RAPIER.ColliderDesc.cuboid(...g.size.map(x=>x/2)),bodies[d.id]);
 }
 function sync(){
  for(const d of Object.values(s.devices))bodies[d.id].setTranslation({x:d.x+designCarrier(s,d.id).offset,y:0,z:34},false);
  engine.propagateModifiedBodyPositionsToColliders();
 }
 function audit(){
  let p=0;const ids=Object.keys(colliders);
  for(let i=0;i<ids.length;i++)for(let j=0;j<i;j++){
   const contact=colliders[ids[i]].contactCollider(colliders[ids[j]],0);
   if(contact)p=Math.max(p,-contact.distance);
  }
  for(const row of mountClearances(s))for(const [key,gap]of Object.entries(row))if(key!=='id'&&gap!==null)p=Math.max(p,-gap);
  s.maxPenetration=Math.max(s.maxPenetration,p);return p;
 }
 sync();
 if(audit()>1e-6){engine.free();throw Error('Initial mechanisms intersect');}
 const observer=createDesignObserver(s);
 function slide(id,delta){
  const d=s.devices[id];if(!d||isFixed(s,id)||d.lock>=.8)return;
  const dx=clamp(d.x+delta,...travel(s,id))-d.x;if(Math.abs(dx)<1e-9)return;
  let fraction=1;
  for(const [other,c]of Object.entries(colliders))if(other!==id){
   const hit=colliders[id].castCollider({x:dx,y:0,z:0},c,{x:0,y:0,z:0},.01,1,false);
   if(hit&&hit.time_of_impact>=0)fraction=Math.min(fraction,hit.time_of_impact);
  }
  d.x+=dx*fraction;sync();audit();
 }
 function turn(target,turns){
  const [id,control]=target?.split(':')??[],d=s.devices[id];if(!d)return;
  if(s.instrument.design==='collimated'&&id==='source')return;
  if(control==='height')d.z=clamp(d.z+turns*(s.instrument.mount==='fine'?2:5),MOUNT.minZ,MOUNT.maxZ);
  else if(control==='lateral')d.y=clamp(d.y+turns,-24,24);
  else if(control==='fine')slide(id,turns*2);
  else if(control==='lock'&&!isFixed(s,id))d.lock=clamp(d.lock+turns,0,1);
  else if(id==='mirror'&&['pitch','yaw'].includes(control)){
   const axis=control==='pitch'?1:2;d.angles[axis]=clamp(d.angles[axis]+turns*.25,-2,2);
  }
  sync();audit();
 }
 function press(target){if(target==='source:power')s.power=!s.power;}
 function sample(){
  const image=observer.reading();
  if(image&&image.rms<.45)s.evidence.push({step:s.action_index,source:'displayed-raster-and-0.1-mm-vernier',design:s.instrument.design,
   object:readScale(s,'source'),...(s.devices.screen?{screen:readScale(s,'screen')}:{mirror:readScale(s,'mirror')}),planes:measuredPlanes(s),...image});
 }
 function answer(a){
  const target=effectiveFocalLength(s.glass),correct=Number.isFinite(a.f)&&Math.abs(a.f-target)<=.02*target;
  s.result={score:correct?1:0,target,submitted:structuredClone(a)};s.phase=correct?'success':'failure';
 }
 return {state:s,observer,slide,turn,press,sample,answer,audit,destroy:()=>engine.free()};
}
