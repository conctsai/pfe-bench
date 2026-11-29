import {common,keys,number} from '../shared/validate.js';
import {random} from '../optics/physics.js';
import {G,AXES,wrap,mechanicalAudit} from './senarmont-geometry.js';
import {nearest,clamp,signal,servoStep,meterStep} from './senarmont-physics.js';

export function createSenarmontWorld(config){
 const seed=common(config,'waveplate'),rng=random(seed);
 const instrument=keys(config.instrument??{},['design'],'instrument');
 if(instrument.design!==G.design)throw Error('Invalid senarmont design');
 const i=keys(config.initial??{},['delta','sourcePower','background','sampleTransmission',
  'compensatorTransmission','slowTransmission','compensatorRetardance','zeros','extinction','angles','slide','range','power'],'initial');
 const nonideal=random(seed^0x91c2a3b4);
 const slowTransmission=number(i.slowTransmission??.12+.12*nonideal(),.08,1,'slowTransmission');
 const delta=number(i.delta??35+110*rng(),0,180,'delta');
 const sourcePower=number(i.sourcePower??3+.6*rng(),2.4,3.8,'sourcePower');
 const background=number(i.background??.002+.018*rng(),0,.04,'background');
 const sampleTransmission=number(i.sampleTransmission??.94,.65,1,'sampleTransmission');
 const compensatorTransmission=number(i.compensatorTransmission??.97,.65,1,'compensatorTransmission');
 keys(i.zeros??{},AXES,'zeros');keys(i.angles??{},AXES,'angles');keys(i.extinction??{},['P','A'],'extinction');
 const calibration={wavelengthNM:635,sampleFast:G.sampleFast,normalIncidence:0,
  compensatorRetardance:nearest(number(i.compensatorRetardance??55+20*nonideal(),30,150,'compensatorRetardance'),.01),
  zeros:Object.fromEntries(AXES.map(id=>[id,nearest(number(i.zeros?.[id]??(rng()-.5)*6,-15,15,'zero'),.01)])),
  extinction:Object.fromEntries(['P','A'].map(id=>[id,number(i.extinction?.[id]??10000,500,1e8,'extinction')])),
  encoderResolution:.01,slideResolution:.01,
  convention:'(+Y,-Z); CW from +X; azimuth = encoder - zero; slow axis phase +retardance'};
 const slide=number(i.slide??G.slideMax,G.slideMin,G.slideMax,'slide');
 const s={task:'waveplate',seed,instrument:{design:G.design},phase:'active',result:null,
  action_index:0,clicks:[],time:0,held:null,evidence:[],records:[],maxPenetration:0,
  calibration:publicCalibration(),axes:{},slide:{position:slide,velocity:0,target:slide},
  winding:{P:0,Q:0,A:0,X:slide/G.slidePitch},power:i.power??false,range:i.range??2,
  indication:background,sensorFlux:0};
 if(typeof s.power!=='boolean'||!G.ranges.includes(s.range))throw Error('Invalid power/range');
 for(const id of AXES){
  const angle=number(i.angles?.[id]??12+35*rng(),-3600,3600,'angle');
  s.axes[id]={position:angle,velocity:0,target:angle};
 }
 // Neither the unknown retardance nor source/throughput truth is exported.
 const parameters={calibration,delta,sourcePower,background,sampleTransmission,compensatorTransmission,slowTransmission};
 let destroyed=false;
 const alive=()=>{if(destroyed)throw Error('World destroyed');};
 const active=()=>{alive();if(s.phase!=='active')throw Error('Session ended');};
 const angleRead=v=>nearest(wrap(v),.01)%360;
 function moving(){return AXES.some(id=>Math.abs(s.axes[id].velocity)>.02||Math.abs(s.axes[id].target-s.axes[id].position)>.02)
  ||Math.abs(s.slide.velocity)>.01||Math.abs(s.slide.target-s.slide.position)>.01;}
 function publicCalibration(){const c=structuredClone(calibration);delete c.compensatorRetardance;return c;}
 function read(){
  alive();const quantum=s.range/G.counts;
  return {time:s.time,lamp:s.power,range:s.range,quantum,
   power:nearest(clamp(s.indication,0,s.range),quantum),overload:s.indication>s.range,
   encoders:Object.fromEntries(AXES.map(id=>[id,angleRead(s.axes[id].position)])),
   demands:Object.fromEntries(AXES.map(id=>[id,angleRead(s.axes[id].target)])),
   velocities:Object.fromEntries(AXES.map(id=>[id,nearest(s.axes[id].velocity,.01)])),
   slide:nearest(s.slide.position,.01),slideDemand:nearest(s.slide.target,.01),moving:moving(),
   calibration:publicCalibration()};
 }
 function sync(){
  const o=signal(parameters,s);s.sensorFlux=o.flux;s.readings=read();
  s.measurement={power:s.readings.power,blockedFraction:o.blocked,plateFraction:o.sample};
  mechanicalAudit(s);
 }
 function turn(id,turns){
  active();number(turns,-20,20,'turns');
  if(AXES.includes(id)){s.axes[id].target+=turns*G.anglePitch;s.winding[id]+=turns;}
  else if(id==='X'){
   const old=s.slide.target;s.slide.target=clamp(old+turns*G.slidePitch,G.slideMin,G.slideMax);
   s.winding.X=s.slide.target/G.slidePitch;
  }else return false;
  sync();return true;
 }
 function press(id){
  active();
  if(id==='power')s.power=!s.power;
  else if(id==='range')s.range=G.ranges[(G.ranges.indexOf(s.range)+1)%G.ranges.length];
  else if(id==='record'){
   s.records.push({id:(s.records.at(-1)?.id??0)+1,step:s.action_index,...read()});
   if(s.records.length>160)s.records.shift();
  }else if(id==='clear')s.records=[];
  else return false;
  sync();return true;
 }
 function advance(seconds){
  active();number(seconds,0,2,'seconds');
  let remaining=seconds,old=signal(parameters,s).power;
  while(remaining>1e-12){
   const dt=Math.min(remaining,G.integrationStep);
   for(const id of AXES){const a=s.axes[id];Object.assign(a,servoStep(a.position,a.velocity,a.target,dt,G.angleSpeed,G.angleTau,G.angleGain));}
   const slide=s.slide;
   Object.assign(slide,servoStep(slide.position,slide.velocity,slide.target,dt,G.slideSpeed,G.slideTau,G.slideGain));
   // The travelling nut cannot pass the two physical end stops.
   if(slide.position<G.slideMin||slide.position>G.slideMax){slide.position=clamp(slide.position,G.slideMin,G.slideMax);slide.velocity=0;}
   const next=signal(parameters,s).power;
   s.indication=meterStep(s.indication,old,next,dt);old=next;remaining-=dt;
   mechanicalAudit(s);
  }
  s.time+=seconds;sync();
  s.evidence.push({step:s.action_index,...read()});
  if(s.evidence.length>1000)s.evidence.splice(0,200);
 }
 function answer(a){
  active();const error=Math.abs(a.delta-delta);
  const ok=Number.isFinite(a.delta)&&a.delta>=0&&a.delta<=180&&error<=5;
  s.result={submitted:structuredClone(a),absoluteErrorDegrees:error,toleranceDegrees:5,score:Number(ok)};
  s.phase=ok?'success':'failure';
 }
 const captive=()=>{active();return false;};
 s.indication=signal(parameters,s).power;sync();
 return {state:s,read,reading:read,turn,press,advance,answer,
  pick:captive,move:captive,rotate:captive,release:captive,
  audit:()=>mechanicalAudit(s),destroy(){destroyed=true;}};
}
