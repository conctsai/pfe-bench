import RAPIER from '../../core/vendor/rapier.mjs';
import {common,keys,number} from '../shared/validate.js';
import {random} from '../optics/physics.js';
import {IDS,parts,fixtures,qpose,nativeAngle,rotationRate} from './geometry.js';
import {trace,advanceMeter,meterReading,clamp} from './physics.js';
import {stokesCertificate} from '../stokes/metrology.js';
let initialized;const xyz=['x','y','z'],v3=a=>({x:a[0],y:a[1],z:a[2]}),zero={x:0,y:0,z:0};
export async function createWaveplateWorld(config){
 const stokes=config.task==='stokes',task=stokes?'stokes':'waveplate';
 const seed=common(config,task),rng=random(seed);
 const inst=keys(config.instrument??{},['mount','meter'],'instrument');
 const i=keys(config.initial??{},[
  'delta','offsets','angles','poses','sourcePower','background','power','range','extinction',
  ...(stokes?['stokes','plateTransmission']:[]),
 ],'initial');
 const mount=inst.mount??'direct',meter=inst.meter??(mount==='direct'?'analog':'digital');
 if(!['direct','worm'].includes(mount)||!['analog','digital'].includes(meter))throw Error('Invalid instrument');
 const ranges=stokes?[.2,2,5,20]:[.2,2,20];
 const delta=number(i.delta??(stokes?86+8*rng():35+110*rng()),stokes?75:0,stokes?105:180,'delta');
 const s={task,seed,instrument:{mount,meter},delta,
  sourcePower:number(i.sourcePower??3+rng()*.6,2.4,3.8,'sourcePower'),
  background:number(i.background??.002+rng()*.018,0,.04,'background'),
  power:i.power??false,range:i.range??(stokes?5:2),indication:0,time:0,held:null,phase:'active',
  action_index:0,result:null,clicks:[],evidence:[],poses:{},angles:{},drives:{},offsets:{},extinction:{},maxPenetration:0,
 };
 if(typeof s.power!=='boolean'||!ranges.includes(s.range))throw Error('Invalid power/range');
 if(stokes){
  let source=i.stokes;
  if(source===undefined){
   const p=.46+.51*rng(),e=(.23+.65*rng())*(rng()<.5?-1:1),az=2*Math.PI*rng();
   const linear=p*Math.sqrt(1-e*e);
   source=[linear*Math.cos(az),linear*Math.sin(az),p*e];
  }
  if(!Array.isArray(source)||source.length!==3)throw Error('Expected three normalized Stokes components');
  for(const x of source)number(x,-1,1,'Stokes component');
  if(Math.hypot(...source)>1+1e-12)throw Error('Unphysical Stokes vector');
  s.sourceStokes=[...source];
  s.plateTransmission=number(i.plateTransmission??.76+.20*rng(),.65,1,'plateTransmission');
 }
 for(const key of ['poses','angles','offsets'])keys(i[key]??{},IDS,key);
 keys(i.extinction??{},['polarizer','analyzer'],'extinction');
 for(const [id,x,y]of [['polarizer',-150,stokes?105:0],['waveplate',0,-95],['analyzer',145,0]]){
  const p={x:x+(rng()-.5)*12,y:y+(rng()-.5)*4,z:5.002,pitch:0,yaw:0,roll:0,
   ...keys(i.poses?.[id]??{},['x','y','z','pitch','yaw','roll'],'pose')};
  for(const [k,v]of Object.entries(p))number(v,...({x:[-360,360],y:[-210,220],z:[0,320],pitch:[-180,180],yaw:[-180,180],roll:[-180,180]})[k],'pose.'+k);
  s.poses[id]=p;
  s.angles[id]=number(i.angles?.[id]??rng()*360,-3600,3600,'angle');
  s.drives[id]=0;
  const offset=i.offsets?.[id]??(stokes?Math.round((rng()-.5)*12)*.5:rng()*180);
  s.offsets[id]=number(offset,-180,180,'axis offset');
  if(id!=='waveplate')s.extinction[id]=number(i.extinction?.[id]??10000,500,1e8,'extinction');
 }
 initialized??=RAPIER.init();await initialized;const world=new RAPIER.World(zero),obstacles=[],bodies={};
 function descriptor(f){const r=f.axis==='x'?{x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2}:f.axis==='y'?{x:0,y:0,z:0,w:1}:{x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2};return (f.type==='box'?RAPIER.ColliderDesc.cuboid(...f.size.map(v=>v/2)):RAPIER.ColliderDesc.cylinder(f.length/2,f.r).setRotation(r)).setTranslation(...f.pos);}
 for(const f of fixtures(task))obstacles.push({c:world.createCollider(descriptor(f)),tag:f.tag});
 for(const id of IDS){const b=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()),colliders=parts(id,s.instrument).map(f=>world.createCollider(descriptor(f),b));bodies[id]={b,colliders};}
 function sync(){for(const [id,p]of Object.entries(s.poses)){bodies[id].b.setTranslation(v3(xyz.map(k=>p[k])),false);bodies[id].b.setRotation(qpose(p),false);}world.propagateModifiedBodyPositionsToColliders();}
 const targets=id=>[...obstacles,...Object.entries(bodies).filter(([key])=>key!==id).flatMap(([key,o])=>o.colliders.map(c=>({c,tag:key})))];
 function penetration(id){let max=0;for(const c of bodies[id].colliders)for(const o of targets(id)){const h=c.contactCollider(o.c,0);if(h)max=Math.max(max,-h.distance);}return max;}
 function audit(){const max=Math.max(...IDS.map(penetration));s.maxPenetration=Math.max(s.maxPenetration,max);return {model:'Rapier swept optic assemblies; Jones ray bundle through finite physical bores',max_penetration:max,max_recorded_penetration:s.maxPenetration};}
 function translate(id,delta){const p=s.poses[id],limits=[[-370,370],[-210,220],[0,340]],d=delta.map((x,j)=>clamp(p[xyz[j]]+x,...limits[j])-p[xyz[j]]),speed=Math.hypot(...d);if(speed<1e-10)return;let fraction=1;for(const c of bodies[id].colliders)for(const o of targets(id)){const contact=c.contactCollider(o.c,.006);if(contact){const approach=contact.normal1.x*d[0]+contact.normal1.y*d[1]+contact.normal1.z*d[2];if(approach<=speed*.001)continue;if(contact.distance<=.0025){fraction=0;continue;}}const h=c.castCollider(v3(d),o.c,zero,.002,1,false);if(h&&h.time_of_impact>=0)fraction=Math.min(fraction,h.time_of_impact);}xyz.forEach((k,j)=>p[k]+=d[j]*fraction);sync();audit();}
 function pick(id){if(bodies[id])s.held=id;}
 function settle(){for(let pass=0;pass<2;pass++)for(const id of IDS.filter(id=>id!==s.held).sort((a,b)=>s.poses[a].z-s.poses[b].z))translate(id,[0,0,-650]);}
 function move(d){if(s.held){translate(s.held,d);settle();}}
 function rotate(a){if(!s.held)return;const id=s.held,p=s.poses[id],start={...p};let last={...p};const count=Math.max(1,Math.ceil(Math.max(...['pitch','yaw','roll'].map(k=>Math.abs(a[k]??0)))/.4));for(let i=1;i<=count;i++){for(const k of ['pitch','yaw','roll'])p[k]=start[k]+(a[k]??0)*i/count;sync();if(penetration(id)>.0018){const stop={...p};let low=0,high=1;for(let j=0;j<16;j++){const f=(low+high)/2;for(const k of ['pitch','yaw','roll'])p[k]=last[k]+(stop[k]-last[k])*f;sync();if(penetration(id)>.0018)high=f;else low=f;}for(const k of ['pitch','yaw','roll'])p[k]=last[k]+(stop[k]-last[k])*low;sync();break;}last={...p};}audit();settle();}
 function release(){if(s.held){s.held=null;settle();}}
 function press(id){if(id==='power')s.power=!s.power;if(id==='range')s.range=ranges[(ranges.indexOf(s.range)+1)%ranges.length];}
 function turn(id,turns){const optic=id?.split(':')[0];if(IDS.includes(optic)&&id.endsWith(':angle')){s.drives[optic]+=turns;s.angles[optic]=((s.angles[optic]+turns*rotationRate(s))%360+360)%360;}}
 let opticalKey=null,opticalCache=null;function optical(){const key=JSON.stringify([s.power,s.sourcePower,s.background,s.delta,s.instrument,s.poses,s.angles,s.offsets,s.extinction,s.sourceStokes,s.plateTransmission]);if(key!==opticalKey){opticalCache=trace(s);opticalKey=key;}return opticalCache;}
 function reading(){return {power:meterReading(s),range:s.range,angles:Object.fromEntries(IDS.map(id=>[id,nativeAngle(s,id)]))};}
 function advance(seconds){const beam=optical();advanceMeter(s,seconds,beam.power);s.evidence.push({step:s.action_index,time:s.time,readings:reading()});if(s.evidence.length>1000)s.evidence.splice(0,200);}
 function answer(a){
  if(stokes){
   const errors=Object.fromEntries(['s1','s2','s3'].map((key,j)=>[key,Math.abs(a[key]-s.sourceStokes[j])]));
   const tolerance=.025,ok=Object.values(errors).every(e=>e<=tolerance);
   s.result={submitted:a,absoluteErrors:errors,tolerance,score:Number(ok)};
   s.phase=ok?'success':'failure';
   return;
  }
  const error=Math.abs(a.delta-s.delta),ok=Number.isFinite(a.delta)&&a.delta>=0&&a.delta<=180&&error<=5;
  s.result={submitted:a,absoluteErrorDegrees:error,toleranceDegrees:5,score:Number(ok)};
  s.phase=ok?'success':'failure';
 }
 sync();if(audit().max_penetration>.002){world.free();throw Error('Initial geometry intersects');}settle();s.indication=optical().power;
 return {state:s,pick,move,rotate,release,turn,press,advance,answer,audit,reading,optical,certificate:()=>stokesCertificate(s),destroy(){world.free();}};
}
