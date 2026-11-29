import RAPIER from '../../core/vendor/rapier.mjs';
import {random,clamp,spotMetrics,effectiveFocalLength,mod180} from './physics.js';
import {METER,detectorReading} from './polarization-meter.js';
import {MOUNT,mountClearances,withdrawalGeometry,isImagingTask} from './geometry.js';
import {SOURCE_CARRIER,RETURN_HEAD,MIRROR,mirrorLead} from '../autocollimation/geometry.js';
import {frontFocalDistance} from '../autocollimation/physics.js';
export const RAIL={length:1200,width:100,height:20,carrier:[66,82,16],minX:40,maxX:1160};
const STANDARD_CARRIER={size:RAIL.carrier,offset:0};
export const carrierGeometry=(s,id)=>s.task==='autocollimation'&&id==='source'?SOURCE_CARRIER:STANDARD_CARRIER;
let initialized;
function number(v,lo,hi,name){if(typeof v!=='number'||!Number.isFinite(v)||v<lo||v>hi)throw Error('Invalid '+name);return v;}
export function configuration(config={}){
 if(Object.keys(config).some(k=>!['task','seed','instrument','initial','execution'].includes(k)))throw Error('Unknown configuration field');
 const task=config.task??'lens';if(!['lens','concave-lens','autocollimation','polarization'].includes(task))throw Error('Unknown task');
 const imaging=task!=='polarization',negative=task==='concave-lens',returnPath=task==='autocollimation';
 const seed=number(config.seed??1,1,4294967295,'seed');if(!Number.isInteger(seed))throw Error('Integer seed required');
 const execution=config.execution??{};
 if(!execution||typeof execution!=='object'||Object.keys(execution).some(k=>k!=='actionBudget'))throw Error('Invalid execution configuration');
 if(execution.actionBudget!==undefined){number(execution.actionBudget,1,2000,'actionBudget');if(!Number.isInteger(execution.actionBudget))throw Error('Integer action budget required');}
 const rng=random(seed),instrument=config.instrument??{},initial=config.initial??{};
 const allowedI=imaging?['mount','diameter']:['detector'];
 if(Object.keys(instrument).some(k=>!allowedI.includes(k)))throw Error('Unknown instrument field');
 const allowedS=negative?['positiveRadius','negativeRadius','positions']:imaging?['radius','index','thickness','positions']:['axisOffset','extinction','background','sourcePower','positions'];
 if(Object.keys(initial).some(k=>!allowedS.includes(k)))throw Error('Unknown initial field');
 const mount=instrument.mount??'fine',diameter=instrument.diameter??50,detector=instrument.detector??'digital';
 if(!['fine','rack'].includes(mount)||![38,50].includes(diameter)||!['digital','analog'].includes(detector))throw Error('Unknown instrument variant');
 const devices={},dev=(id,x,z=110)=>devices[id]={id,x,y:0,z,angles:[0,0,0],angle:0,lock:0};
 dev('source',80);
 if(returnPath){
  dev('lens',260+rng()*58,105+rng()*13);devices.lens.y=-4+rng()*8;
  dev('mirror',560+rng()*130,108+rng()*7);devices.mirror.y=-3+rng()*6;
  devices.mirror.angles=[0,-.32+rng()*.64,-.32+rng()*.64];
 }else{
  dev('screen',negative?960:1080,108+rng()*7);
  if(imaging){dev('lens',negative?330:420+rng()*180,103+rng()*14);devices.lens.y=-5+rng()*10;}
  else{dev('polarizer',390,107+rng()*6);dev('analyzer',720,107+rng()*6);devices.polarizer.angle=15+rng()*35;devices.analyzer.angle=85+rng()*40;}
 }
 if(negative){
  dev('concave',480,106+rng()*8);devices.concave.withdrawal=120;
  dev('intermediate',640,106+rng()*8);devices.intermediate.withdrawal=0;
 }
 for(const [id,values] of Object.entries(initial.positions??{})){
  if(!devices[id]||!values||typeof values!=='object'||Object.keys(values).some(k=>!['x','y','z','angle','lock',...(devices[id].withdrawal!==undefined?['withdrawal']:[]),...(id==='mirror'?['pitch','yaw']:[])].includes(k)))throw Error('Invalid device position');
  for(const [k,v] of Object.entries(values)){
   if(k==='pitch'||k==='yaw')devices[id].angles[k==='pitch'?1:2]=number(v,-MIRROR.tiltLimit,MIRROR.tiltLimit,id+'.'+k);
   else devices[id][k]=number(v,...({x:[40,1160],y:[-24,24],z:[MOUNT.minZ,MOUNT.maxZ],angle:[-360,360],lock:[0,1],withdrawal:[0,120]}[k]),id+'.'+k);
  }
 }
 const s={task,seed,instrument:{mount,diameter,detector},devices,power:true,time:0,held:null,phase:'active',action_index:0,result:null,evidence:[],clicks:[],maxPenetration:0};
 const bounds=Object.values(devices).map(d=>{
  const carrier=carrierGeometry(s,d.id),x=d.x+carrier.offset,r=carrier.size[0]/2;
  return [x-r,x+r];
 }).sort((a,b)=>a[0]-b[0]);
 if(bounds.some(([lo],i)=>i&&lo-bounds[i-1][1]<.01))throw Error('Initial carriers intersect');
 if(returnPath&&(devices.source.x>1104||devices.lens.x<=devices.source.x||devices.mirror.x-devices.source.x<340||devices.mirror.x<=devices.lens.x))throw Error('Invalid return-path layout');
 if(negative){
  s.glass={radius:number(initial.positiveRadius??(119+9*rng()),119,128,'positiveRadius'),index:1.5,thickness:7,aperture:diameter/2-2};
  s.negativeGlass={radius:number(initial.negativeRadius??(152+18*rng()),152,170,'negativeRadius'),index:1.5,thickness:6,aperture:diameter/2-2,shape:'biconcave'};
  s.diaphragmRadius=6;
 }else if(returnPath){
  s.glass={radius:number(initial.radius??(122+rng()*52),122,174,'radius'),
   index:number(initial.index??(1.49+rng()*.06),1.49,1.55,'index'),
   thickness:number(initial.thickness??(6.5+rng()*2.5),6.5,9,'thickness'),aperture:diameter/2-2};
  s.diaphragmRadius=RETURN_HEAD.pupil;
 }else if(task==='lens')s.glass={radius:number(initial.radius??(112+rng()*65),100,200,'radius'),index:number(initial.index??(1.49+rng()*.04),1.45,1.65,'index'),thickness:number(initial.thickness??7,6.5,9,'thickness'),aperture:diameter/2-2};
 else Object.assign(s,{detectorRange:0,axisOffset:number(initial.axisOffset??(rng()*180),0,180,'axisOffset'),extinction:number(initial.extinction??(22+rng()*48),10,100,'extinction'),background:number(initial.background??(.01+rng()*.025),0,.08,'background'),sourcePower:number(initial.sourcePower??(1.5+rng()*.7),.5,2.5,'sourcePower')});
 return s;
}
export async function createWorld(config){
 const s=configuration(config);initialized??=RAPIER.init();await initialized;
 const world=new RAPIER.World({x:0,y:0,z:0}),bodies={},colliders={},withdrawals={};
 // Rail-mounted carriers have one translational joint. Their exact visible
 // bounding solids are swept with Rapier before committing displacement.
 for(const d of Object.values(s.devices)){
  const carrier=carrierGeometry(s,d.id);
  const b=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(d.x+carrier.offset,0,RAIL.height+14));
  bodies[d.id]=b;colliders[d.id]=world.createCollider(RAPIER.ColliderDesc.cuboid(...carrier.size.map(x=>x/2)),b);
  if(d.withdrawal!==undefined){
   const geometry=withdrawalGeometry(s,d.id),make=size=>{
    const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    return {body,collider:world.createCollider(RAPIER.ColliderDesc.cuboid(...size.map(x=>x/2)),body)};
   };
   withdrawals[d.id]={geometry,tab:make(geometry.tabSize),stops:geometry.stops.map(()=>make(geometry.stopSize))};
  }
 }
 function sync(){
  for(const d of Object.values(s.devices)){
   bodies[d.id].setTranslation({x:d.x+carrierGeometry(s,d.id).offset,y:0,z:RAIL.height+14},false);
   const slide=withdrawals[d.id];
   if(slide){
    const set=(part,offset,travel=0)=>part.body.setTranslation({x:d.x+offset[0],y:d.y+offset[1],z:d.z+offset[2]+travel},false);
    set(slide.tab,slide.geometry.tab,d.withdrawal);
    slide.stops.forEach((stop,i)=>set(stop,slide.geometry.stops[i]));
   }
  }
  world.propagateModifiedBodyPositionsToColliders();
 }
 sync();
 function audit(){
  let p=0;const ids=Object.keys(colliders);
  for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
   const contact=colliders[ids[i]].contactCollider(colliders[ids[j]],0);
   if(contact)p=Math.max(p,-contact.distance);
  }
  for(const slide of Object.values(withdrawals))for(const stop of slide.stops){
   const contact=slide.tab.collider.contactCollider(stop.collider,0);
   if(contact)p=Math.max(p,-contact.distance);
  }
  for(const row of mountClearances(s))for(const [key,gap] of Object.entries(row))if(key!=='id'&&gap!==null)p=Math.max(p,-gap);
  s.maxPenetration=Math.max(s.maxPenetration,p);return p;
 }
 function slide(id,delta){
  const d=s.devices[id];if(!d||d.lock>=.8)return;
  const maxX=s.task==='autocollimation'&&id==='source'?1104:RAIL.maxX;
  const dx=clamp(d.x+delta,RAIL.minX,maxX)-d.x;if(Math.abs(dx)<1e-9)return;
  let fraction=1;
  for(const [other,c] of Object.entries(colliders))if(other!==id){
   const hit=colliders[id].castCollider({x:dx,y:0,z:0},c,{x:0,y:0,z:0},.01,1,false);
   if(hit&&hit.time_of_impact>=0)fraction=Math.min(fraction,hit.time_of_impact);
  }
  d.x+=dx*fraction;sync();audit();
 }
 function turn(target,turns){
  const [id,control]=target?.split(':')??[],d=s.devices[id];if(!d)return;
  if(control==='height')d.z=clamp(d.z+turns*(s.instrument.mount==='fine'?2:5),MOUNT.minZ,MOUNT.maxZ);
  else if(control==='lateral')d.y=clamp(d.y+turns, -24,24);
  else if(control==='lock')d.lock=clamp(d.lock+turns,0,1);
  else if(control==='fine')slide(id,turns*2);
  else if(control==='angle')d.angle=((d.angle+turns*360)%360+360)%360;
  else if(id==='mirror'&&(control==='pitch'||control==='yaw')){
   const axis=control==='pitch'?1:2;
   d.angles[axis]=clamp(d.angles[axis]+turns*mirrorLead(s),-MIRROR.tiltLimit,MIRROR.tiltLimit);
  }
  else if(control==='withdraw'&&withdrawals[id]){
   const slide=withdrawals[id],delta=clamp(d.withdrawal+turns*10,0,slide.geometry.stroke)-d.withdrawal;
   if(Math.abs(delta)>1e-10){
    const stop=slide.stops[delta>0?1:0];
    const hit=slide.tab.collider.castCollider({x:0,y:0,z:delta},stop.collider,{x:0,y:0,z:0},.01,1,false);
    d.withdrawal+=delta*(hit?Math.min(1,Math.max(0,hit.time_of_impact)):1);
   }
  }
  sync();
  audit();
 }
 function press(target){
  if(target==='source:power')s.power=!s.power;
  else if(s.task==='polarization'&&target==='meter:range')s.detectorRange=(s.detectorRange+1)%METER.multipliers.length;
 }
 function sample(){
  if(s.task==='autocollimation')return;
  if(isImagingTask(s)){const m=spotMetrics(s);if(s.power&&m.rms<.65&&Math.hypot(...m.centroid)<25)s.evidence.push({step:s.action_index,lens:s.devices.lens.x,source:s.devices.source.x,screen:s.devices.screen.x,...m});}
  else s.evidence.push({step:s.action_index,angle:s.devices.analyzer.angle-s.devices.polarizer.angle,...detectorReading(s),on:s.power});
 }
 function answer(a){
  let correct=false,target;
  if(isImagingTask(s)){target=s.task==='autocollimation'?frontFocalDistance(s.glass):effectiveFocalLength(s.task==='concave-lens'?s.negativeGlass:s.glass);correct=Number.isFinite(a.f)&&Math.abs(a.f-target)<=Math.abs(target)*.02;}
  else{target={theta0:s.axisOffset,r:s.extinction};const error=Math.abs(mod180(a.theta0-s.axisOffset+90)-90);correct=Number.isFinite(a.r)&&error<=2&&Math.abs(a.r-s.extinction)<=s.extinction*.08;}
  // Result-based grading. Observation evidence is diagnostics, not an undisclosed
  // mandatory path or a fixed number of readings the prompt never asked for.
  s.result={score:correct?1:0,target,submitted:a,...(s.task==='polarization'?{correct}:{})};s.phase=correct?'success':'failure';
 }
 return {state:s,slide,turn,press,sample,answer,audit,destroy:()=>world.free()};
}
