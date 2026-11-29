import {common,keys,number} from '../shared/validate.js';
import {random} from '../optics/physics.js';
import {G,wrap,mechanicalAudit} from './design-geometry.js';
import {clamp,nearest,createPupil,pupilRates,digitizeCells,motorStep,thermalStep,sourceGain} from './design-physics.js';

export function createRotatingWorld(config) {
 const seed=common(config,'stokes'),rng=random(seed);
 const instrument=keys(config.instrument??{},['design'],'instrument');
 if(instrument.design!==G.design)throw Error('Invalid rotating-retarder design');
 const i=keys(config.initial??{},['stokes','delta','sourcePower','background','plateTransmission',
  'plateZero','analyzerAxis','extinction','angle','speed','exposure','power','running'],'initial');
 const delta=number(i.delta??86+8*rng(),75,105,'delta');
 const sourcePower=number(i.sourcePower??3+.6*rng(),2.4,3.8,'sourcePower');
 const background=number(i.background??.002+.018*rng(),0,.04,'background');
 let source=i.stokes;
 if(source===undefined){
  const p=.46+.51*rng(),ellipticity=(.23+.65*rng())*(rng()<.5?-1:1),az=2*Math.PI*rng();
  const linear=p*Math.sqrt(1-ellipticity**2);
  source=[linear*Math.cos(az),linear*Math.sin(az),p*ellipticity];
 }
 if(!Array.isArray(source)||source.length!==3)throw Error('Expected three Stokes components');
 source=source.map(v=>number(v,-1,1,'Stokes component'));
 if(Math.hypot(...source)>1+1e-12)throw Error('Unphysical Stokes vector');
 // Unknown source and throughput stay closure-private. Calibration is public.
 const transmission=number(i.plateTransmission??.76+.20*rng(),.65,1,'plateTransmission');
 const calibration=Object.freeze({retardance:nearest(delta,.01),
  plateZero:nearest(number(i.plateZero??(rng()-.5)*5,-10,10,'plateZero'),.01),
  analyzerAxis:nearest(number(i.analyzerAxis??(rng()-.5)*3,-10,10,'analyzerAxis'),.01),
  extinction:number(i.extinction??5000,500,1e8,'extinction'),
  diattenuator:Object.freeze({parallel:G.diattenuator.parallel,perpendicular:G.diattenuator.perpendicular,
   axisOffset:G.diattenuator.axisOffset,phase:G.diattenuator.phase}),
  field:Object.freeze({gradient:G.fieldGradient}),
  pupil:Object.freeze({width:G.sensorWidth,cells:G.pixels,magnification:-1}),
  beam:Object.freeze({u:G.beamU,v:G.beamV,waist:G.waist,radius:G.beamRadius}),
  detector:Object.freeze({bias:G.biasADU,slope:G.logSlope,referenceEnergyNJ:G.referenceEnergy*1e6,wellNJ:G.adcMax/G.gain*1e6}),
  source:Object.freeze({coefficient:G.thermal.coefficient,referenceTemperature:G.thermal.ambient}),
  gain:G.gain,biasADU:G.biasADU,adcBits:14,wavelengthNM:635,
  convention:'(+Y,-Z); s3=2 Im(conj(E0) E1)/S0; slow axis phase +delta'});
 const angle=number(i.angle??20+50*rng(),-3600,3600,'angle');
 const speedInput=number(i.speed??1500,G.speedMin,G.speedMax,'speed');
 const exposureInput=number(i.exposure??.020,G.exposureMin,G.exposureMax,'exposure');
 const s={task:'stokes',seed,instrument:{design:G.design},phase:'active',result:null,
  action_index:0,clicks:[],time:0,held:null,maxPenetration:0,evidence:[],
  calibration:{...calibration},temperature:G.thermal.ambient,angle,omega:0,jogDemand:angle,jogTarget:nearest(angle,.01),
  speed:nearest(speedInput,.1),exposure:nearest(exposureInput,.0001),
  power:i.power??false,running:i.running??false,
  winding:{jog:0,speed:(speedInput-G.speedMin)/G.speedPitch,exposure:(exposureInput-G.exposureMin)/G.exposurePitch},
  frame:null,frameSequence:0,records:[],probe:null};
 if(typeof s.power!=='boolean'||typeof s.running!=='boolean')throw Error('Invalid switch');
 const pupil=createPupil();
 let destroyed=false,mode='expose',remaining=s.exposure,pending=null;
 let shot={startTime:0,startAngle:angle,startOmega:0,exposure:s.exposure,energy:new Float64Array(G.pixels**2),temperatureIntegral:0};
 function alive(){if(destroyed)throw Error('World destroyed');}
 function active(){alive();if(s.phase!=='active')throw Error('Session ended');}
 function frameReading(){
  if(!s.frame)return null;
  const {pixels,...reading}=s.frame,n=G.pixels;
  const index=s.probe?s.probe[1]*n+s.probe[0]:s.frame.peakIndex;
  const i=index%n,j=Math.floor(index/n),pitch=G.sensorWidth/n;
  return {...reading,code:pixels[index],mode:s.probe?'PIXEL':'PEAK',
   u:nearest((i+.5-n/2)*pitch,.001),v:nearest((j+.5-n/2)*pitch,.001)};
 }
 function read(){
  alive();return {time:s.time,power:s.power,running:s.running,
   encoder:nearest(wrap(s.angle),.01)%360,omega:nearest(s.omega,.01),
   jog:wrap(s.jogTarget),speed:s.speed,exposure:s.exposure,
   calibration:{...calibration},frame:frameReading(),records:s.records.map(r=>({...r}))};
 }
 function turn(id,turns){
  active();number(turns,-20,20,'turns');
  if(id==='jog'){
   // Electronic handwheel changes a position demand; it cannot teleport Q.
   // In RUN the velocity loop owns the same spindle, so jog is disengaged.
   if(s.running)return false;
   s.jogDemand+=turns*G.jogPitch;s.jogTarget=nearest(s.jogDemand,.01);s.winding.jog+=turns;
  }else if(id==='speed'){
   s.winding.speed=clamp(s.winding.speed+turns,0,(G.speedMax-G.speedMin)/G.speedPitch);
   s.speed=clamp(nearest(G.speedMin+s.winding.speed*G.speedPitch,.1),G.speedMin,G.speedMax);
  }else if(id==='exposure'){
   s.winding.exposure=clamp(s.winding.exposure+turns,0,(G.exposureMax-G.exposureMin)/G.exposurePitch);
   s.exposure=clamp(nearest(G.exposureMin+s.winding.exposure*G.exposurePitch,.0001),G.exposureMin,G.exposureMax);
  }else return false;
  mechanicalAudit(s);return true;
 }
 function press(id){
  active();
  const cell=typeof id==='string'?/^probe:(\d+):(\d+)$/.exec(id):null;
  if(cell){
   const i=Number(cell[1]),j=Number(cell[2]);if(i>=G.pixels||j>=G.pixels)return false;
   s.probe=[i,j];return true;
  }
  if(id==='peak'){s.probe=null;return true;}
  if(id==='power')s.power=!s.power;
  else if(id==='motor'){
   s.running=!s.running;
   if(!s.running){s.jogDemand=s.angle;s.jogTarget=nearest(s.angle,.01);}
  }else if(id==='record'){
   if(!s.frame)return false;
   s.records.push({...frameReading(),step:s.action_index});
   if(s.records.length>120)s.records.shift();
  }else if(id==='clear')s.records=[];
  else return false;
  return true;
 }
 function beginExposure(){
  mode='expose';remaining=s.exposure;
  shot={startTime:s.time,startAngle:s.angle,startOmega:s.omega,exposure:s.exposure,energy:new Float64Array(G.pixels**2),temperatureIntegral:0};
 }
 function boundary(){
  if(mode==='expose'){
   const pixels=digitizeCells(shot.energy,shot.exposure,background);
   // The hardware latches encoder counts at the two shutter edges. It does
   // not measure an exposure-mean angle or apply an optical phase correction.
   const closeCount=nearest(s.angle,.01),openCount=nearest(shot.startAngle,.01);
   pending={id:s.frameSequence+1,time:nearest(shot.startTime+shot.exposure,.0001),
    endAngle:wrap(closeCount),travel:nearest(closeCount-openCount,.01),
    rateOpen:nearest(shot.startOmega,.1),rateClose:nearest(s.omega,.1),
    exposure:shot.exposure,temperature:nearest(shot.temperatureIntegral/shot.exposure,.1),...pixels};
   mode='readout';remaining=G.readoutSeconds;
  }else{
   s.frame=pending;s.frameSequence++;pending=null;beginExposure();
  }
 }
 function advance(seconds){
  active();number(seconds,0,2,'seconds');
  let left=seconds;
  while(left>1e-12){
   if(remaining<1e-12){boundary();continue;}
   const dt=Math.min(left,remaining,G.integrationStep);
   const demand=s.running?s.speed:clamp(G.servoGain*(s.jogTarget-s.angle),-s.speed,s.speed);
   const middle=motorStep(s.angle,s.omega,demand,dt/2).angle;
   const step=motorStep(s.angle,s.omega,demand,dt);
   s.angle=step.angle;s.omega=step.omega;
   const thermal=thermalStep(s.temperature,s.power,dt),midTemperature=thermalStep(s.temperature,s.power,dt/2).temperature;
   s.temperature=thermal.temperature;
   if(mode==='expose'){
    shot.temperatureIntegral+=thermal.integral;
    if(s.power){
     const rate=pupilRates(source,middle,calibration,pupil),scale=sourcePower*sourceGain(midTemperature)*transmission*dt;
     for(const cell of pupil.cells)shot.energy[cell.k]+=scale*rate[cell.k];
    }
   }
   remaining-=dt;left-=dt;s.time+=dt;
   if(remaining<1e-12)boundary();
  }
  mechanicalAudit(s);
  s.evidence.push({step:s.action_index,time:s.time,frame:frameReading()});
  if(s.evidence.length>500)s.evidence.splice(0,100);
 }
 function answer(a){
  active();keys(a,['action','s1','s2','s3'],'answer');
  const errors={};
  for(const [j,k]of ['s1','s2','s3'].entries()){
   number(a[k],-Number.MAX_VALUE,Number.MAX_VALUE,k);
   errors[k]=Math.abs(a[k]-source[j]);
  }
  // Same joint score and units as the unchanged legacy stokes task.
  // No procedure, image count, motor setting or fit residual is graded.
  const tolerance=.025,ok=Object.values(errors).every(e=>e<=tolerance);
  s.result={submitted:{...a},absoluteErrors:errors,tolerance,score:Number(ok)};
  s.phase=ok?'success':'failure';return structuredClone(s.result);
 }
 mechanicalAudit(s);
 return {state:s,read,turn,press,advance,answer,audit:()=>mechanicalAudit(s),
  // The module is bolted to its rail: no pickup, translation or tilt DOF.
  pick(){return false;},move(){return false;},rotate(){return false;},release(){},
  destroy(){destroyed=true;}};
}
