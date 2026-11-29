import RAPIER from '../../core/vendor/rapier.mjs';
import {THREE} from '../shared/stage.js';
import {common,keys,number} from '../shared/validate.js';
import {random,clamp} from '../optics/physics.js';
import {fixtures,BATHS,STEP_BATHS,RACK,PROBE_PARTS} from './geometry.js';
import {advanceThermal,immersion,meterReading,nativeMeterReading,voltage} from './physics.js';
import {advanceStep,stepTargets,stepReadout} from '../thermocouple-step/physics.js';
import {spotReading,coilTemperatureReading} from './galvanometer.js';
let initialized;const v3=a=>({x:a[0],y:a[1],z:a[2]}),zero={x:0,y:0,z:0},axes=['x','y','z'];
const qpose=p=>new THREE.Quaternion().setFromEuler(new THREE.Euler(p.pitch*Math.PI/180,p.yaw*Math.PI/180,p.roll*Math.PI/180));
export async function createThermocoupleWorld(config){
 const step=config.task==='thermocouple-step',task=step?'thermocouple-step':'thermocouple';
 const seed=common(config,task),rng=random(seed),instrument=keys(config.instrument??{},['meter','probe'],'instrument');
 const initial=keys(config.initial??{},['seebeck','curvature','voltageOffset','ambient','poses','power',
  ...(step?['hotTemperature','liquidH','shellCoupling','thermalScale']:['unknownTemperature','standardTemperatures','probeTemperature']),
 ],'initial');
 // The assigned probe remains the original bead. An explicitly selected
 // legacy analog fixture still defaults to its original sheathed probe.
 const meter=instrument.meter??(step?'digital':'analog'),probe=instrument.probe??(instrument.meter==='analog'?'sheathed':'bead');
 if(!['digital','analog'].includes(meter)||!['bead','sheathed'].includes(probe))throw Error('Invalid instrument');
 const ambient=number(initial.ambient??(20+rng()*6),15,30,'ambient');
 let baths;
 if(step){
  baths=STEP_BATHS.map(b=>({...b,temperature:b.id==='R'?ambient:number(initial.hotTemperature??(67+rng()*15),60,85,'hotTemperature')}));
 }else{
  // Three independent calibration baths. The broad upper interval resolves
  // thermopower curvature while A/C enclose every allowed default X value.
  // Preserve these three RNG draws and the subsequent X draw exactly in order.
  const standards=initial.standardTemperatures??[25+rng()*3,33+rng()*4,84+rng()*2];
  if(!Array.isArray(standards)||standards.length!==3)throw Error('Three standards required');
  standards.forEach((v,i)=>number(v,...[[25,35],[33,62],[74,88]][i],'standardTemperatures'));
  if(!(standards[0]<standards[1]&&standards[1]<standards[2]))throw Error('Standards must be distinct and ordered');
  const temperatures=[0,...standards,number(initial.unknownTemperature??(37+rng()*33),30,74,'unknownTemperature')];
  baths=BATHS.map((b,i)=>({...b,temperature:temperatures[i]}));
 }
 const radius=probe==='bead'?1.6:2.2;
 const s={task,seed,instrument:step?{meter,probe,timer:meter}:{meter,probe},ambient,
  seebeck:number(initial.seebeck??(.034+rng()*.019),.03,.06,'seebeck'),
  // Local thermopower slope 0.09..0.11 microvolt/K^2; no new RNG draws.
  curvature:number(initial.curvature??(step?.000015+rng()*.00003:.000045+rng()*.00001),-.00002,.00006,'curvature'),
  voltageOffset:number(initial.voltageOffset??(step?.04+.07*rng():-.08-.04*rng()),step?0:-.15,.15,'voltageOffset'),
  zeroAdjust:0,power:initial.power??false,baths,probes:{},held:null,time:0,indication:0,needleVelocity:0,
  optical:!step&&meter==='analog',coilTemperature:ambient,coilDeflection:0,coilVelocity:0,
  action_index:0,phase:'active',clicks:[],result:null,maxPenetration:0,evidence:[],
 };
 // Preserve original target draws; the independent stream only sets constitutive dispersion.
 if(!step)s.cubic=-(0.85+.05*random(seed+77155)())*1e-6;
 if(step){
  s.clock=0;s.running=false;
  s.liquidH=number(initial.liquidH??(650+550*rng()),560,1200,'liquidH');
  s.shellCoupling=number(initial.shellCoupling??(.009+.015*rng()),.009,.03,'shellCoupling');
  s.thermalScale=number(initial.thermalScale??(.82+.4*rng()),.75,1.3,'thermalScale');
  if(s.power)s.indication=s.voltageOffset;
 }
 if(typeof s.power!=='boolean')throw Error('Invalid power');
 keys(initial.poses??{},['hot','cold'],'poses');
 for(const id of ['cold','hot']){
  const [x,y]=RACK[id],coldRef=step&&id==='cold';
  const pose={x:coldRef?baths[0].x:x,y:coldRef?baths[0].y:y,z:coldRef?29.003:8+radius+.002,
   pitch:0,yaw:0,roll:0,...keys(initial.poses?.[id]??{},['x','y','z','pitch','yaw','roll'],'pose')};
  for(const [k,v]of Object.entries(pose))number(v,k==='z'?0:-500,k==='z'?400:500,'pose.'+k);
  s.probes[id]={id,radius,pose,temperature:number(initial.probeTemperature??ambient,0,100,'probeTemperature')};
  if(step)s.probes[id].shellTemperature=ambient;
 }
 const truth=step?stepTargets(s):null;
 initialized??=RAPIER.init();await initialized;const world=new RAPIER.World(zero),obstacles=[],probes={};
 function fixed(f){let desc;if(f.type==='box')desc=RAPIER.ColliderDesc.cuboid(...f.size.map(v=>v/2));else if(f.type==='cylinder')desc=RAPIER.ColliderDesc.cylinder(f.length/2,f.r).setRotation(f.axis==='y'?{x:0,y:0,z:0,w:1}:{x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2});else desc=RAPIER.ColliderDesc.convexHull(new Float32Array(f.vertices.flat()));const c=world.createCollider(desc.setTranslation(...f.pos));obstacles.push({c,tag:f.tag});}
 for(const f of fixtures(baths,step,s.optical))fixed(f);
 for(const p of Object.values(s.probes)){
  const b=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()),parts=[];
  parts.push(world.createCollider(RAPIER.ColliderDesc.ball(radius),b));
  for(const part of PROBE_PARTS){let d=part.type==='box'?RAPIER.ColliderDesc.cuboid(...part.size.map(v=>v/2)):RAPIER.ColliderDesc.cylinder(part.length/2,part.r).setRotation({x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2});parts.push(world.createCollider(d.setTranslation(...part.pos),b));}
  probes[p.id]={b,parts};
 }
 function sync(){for(const p of Object.values(s.probes)){probes[p.id].b.setTranslation(v3(axes.map(k=>p.pose[k])),false);probes[p.id].b.setRotation(qpose(p.pose),false);}world.propagateModifiedBodyPositionsToColliders();}
 function targets(id){return [...obstacles,...Object.entries(probes).filter(([key])=>key!==id).flatMap(([key,o])=>o.parts.map(c=>({c,tag:key})))];}
 function penetration(id){let max=0;for(const c of probes[id].parts)for(const o of targets(id)){const h=c.contactCollider(o.c,0);if(h)max=Math.max(max,-h.distance);}return max;}
 function audit(){const max=Math.max(...Object.keys(probes).map(penetration));s.maxPenetration=Math.max(s.maxPenetration,max);return {model:step?'Rapier probe geometry with coupled thermal nodes and meter dynamics':s.optical?'Rapier probes; current drive, Cu-sense thermal state, oblique-field torque and specular screen ray':'Rapier swept probe solids with lumped thermal junction ODE',max_penetration:max,max_recorded_penetration:s.maxPenetration};}
 function translate(id,d){const p=s.probes[id],velocity=v3(d),speed=Math.hypot(...d);if(speed<1e-10)return;let fraction=1;
  for(const c of probes[id].parts)for(const o of targets(id)){
   const contact=c.contactCollider(o.c,.006);if(contact&&contact.normal1.x*d[0]+contact.normal1.y*d[1]+contact.normal1.z*d[2]<=speed*.001)continue;
   const hit=c.castCollider(velocity,o.c,zero,.002,1,false);if(hit&&hit.time_of_impact>=0)fraction=Math.min(fraction,hit.time_of_impact);
  }
  axes.forEach((k,i)=>p.pose[k]+=d[i]*fraction);sync();audit();
 }
 function pick(id){if(probes[id])s.held=id;}
 function move(d){if(s.held)translate(s.held,d);}
 function rotate(a){if(!s.held)return;const id=s.held,p=s.probes[id],start={...p.pose};let last={...start};const n=Math.max(1,Math.ceil(Math.max(...['pitch','yaw','roll'].map(k=>Math.abs(a[k]??0)))/.4));for(let i=1;i<=n;i++){for(const k of ['pitch','yaw','roll'])p.pose[k]=start[k]+(a[k]??0)*i/n;sync();if(penetration(id)>.0018){const stop={...p.pose};let lo=0,hi=1;for(let j=0;j<16;j++){const t=(lo+hi)/2;for(const k of ['pitch','yaw','roll'])p.pose[k]=last[k]+(stop[k]-last[k])*t;sync();if(penetration(id)>.0018)hi=t;else lo=t;}for(const k of ['pitch','yaw','roll'])p.pose[k]=last[k]+(stop[k]-last[k])*lo;sync();break;}last={...p.pose};}audit();}
 function release(){if(s.held){translate(s.held,[0,0,-450]);s.held=null;}}
 function press(id){
  if(id==='power')s.power=!s.power;
  if(step&&id==='timer:start')s.running=!s.running;
  if(step&&id==='timer:reset'&&!s.running)s.clock=0;
 }
 function turn(id,t){if(id==='zero')s.zeroAdjust=clamp(s.zeroAdjust+.03*t,-.25,.25);}
 function advance(t){if(step)advanceStep(s,t);else advanceThermal(s,t);s.evidence.push({step:s.action_index,time:s.time,reading:meterReading(s),...(s.optical?{screen_mm:spotReading(s),coil_C:coilTemperatureReading(s)}:{}),junctions:Object.fromEntries(Object.entries(s.probes).map(([id,p])=>[id,{temperature:p.temperature,...immersion(s,p)}]))});if(s.evidence.length>2500)s.evidence.splice(0,500);}
 function answer(a){
  if(step){
   const errors={t50:Math.abs(a.t50-truth.t50),t90:Math.abs(a.t90-truth.t90)};
   const tolerance={t50:Math.max(.12,.05*truth.t50),t90:Math.max(.18,.05*truth.t90)};
   const ok=errors.t50<=tolerance.t50&&errors.t90<=tolerance.t90;
   s.result={submitted:a,errors,tolerance,score:Number(ok)};s.phase=ok?'success':'failure';return;
  }
  const error=Math.abs(a.T-s.baths.find(b=>b.id==='X').temperature),tolerance=.5,ok=Number.isFinite(a.T)&&error<=tolerance;
  s.result={submitted:a,error,tolerance,score:ok?1:0};s.phase=ok?'success':'failure';
 }
 sync();if(audit().max_penetration>.002){world.free();throw Error('Initial geometry intersects');}
 return {state:s,pick,move,rotate,release,turn,press,advance,answer,audit,reading:()=>meterReading(s),nativeReading:()=>nativeMeterReading(s),readout:()=>s.optical?{x:spotReading(s),coilC:coilTemperatureReading(s)}:{mV:nativeMeterReading(s)},stepReading:()=>stepReadout(s),measurement:()=>({voltage:voltage(s),immersion:Object.fromEntries(Object.entries(s.probes).map(([id,p])=>[id,immersion(s,p)]))}),destroy(){world.free();}};
}
