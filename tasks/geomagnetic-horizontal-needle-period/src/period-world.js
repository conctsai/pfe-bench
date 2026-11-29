import {common,keys,number} from '../shared/validate.js';
import {G} from './geometry.js';
import {P} from './period-geometry.js';
import {clamp,deg} from './physics.js';
import {axialField,periodTargetCurrent,newScope,triggerScope,advancePeriod,periodReading,refreshReadings} from './period-physics.js';

export function createPeriodWorld(config){
 const seed=common(config,'geomagnetic-horizontal');
 keys(config.instrument,['variant','hardening'],'instrument');
 if(config.instrument.variant!=='needle-period')throw Error('Invalid instrument.variant');
 const hardening=config.instrument.hardening??false;
 if(typeof hardening!=='boolean')throw Error('Invalid instrument.hardening');
 const initial=config.initial===undefined?{}:config.initial;
 keys(initial,['currentA','azimuthDeg','power','polarity'],'initial');
 const currentSettingA=initial.currentA===undefined?0:number(initial.currentA,0,P.currentMaxA,'initial.currentA');
 const azimuthDeg=initial.azimuthDeg===undefined?0:number(initial.azimuthDeg,P.azimuthMinDeg,P.azimuthMaxDeg,'initial.azimuthDeg');
 const power=initial.power===undefined?false:initial.power,polarity=initial.polarity===undefined?1:initial.polarity;
 if(typeof power!=='boolean')throw Error('Invalid initial.power');
 if(polarity!==1&&polarity!==-1)throw Error('Invalid initial.polarity');
 let rng=seed>>>0;
 function random(){
  rng=(rng+0x6d2b79f5)>>>0;let x=rng;x=Math.imul(x^(x>>>15),x|1);
  x^=x+Math.imul(x^(x>>>7),x|61);return ((x^(x>>>14))>>>0)/4294967296;
 }
 // Preserve the original site's random draws and answer contract.
 const device=Object.freeze({fieldUT:23+21*random(),declinationDeg:-9+18*random(),
  currentGain:.984+.032*random(),reverseGain:.994+.012*random(),
  momentAm2:(.014+.010*random())*.05,inertiaKgM2:(6+4*random())*1e-8,
  dragKgM2S:(1+.5*random())*1e-8,coilSkewDeg:18+10*random(),torsionNm:(1.1+.4*random())*5e-9,
  opticalZeroV:-.12+.24*random(),opticalGainV:1.25+.4*random(),
  meterZeroA:.001+.002*random(),meterGain:.94+.10*random(),
  clockGain:.94+.12*random(),noisePhase:6.28*random(),
  susceptibilityAm2PerT:6+4*random(),susceptibilitySlopePerK:-.012-.008*random(),
  torsionCubic:.25+.3*random(),opticalCubicV:.45+.45*random(),meterQuadraticPerA:2.5+1.5*random()});
 const state={phase:'active',action_index:0,clicks:[],result:null,variant:'needle-period',hardening,
  coilSkewDeg:device.coilSkewDeg,t:0,currentSettingA,currentA:0,azimuthDeg,power,polarity,
  damper:true,pressurePa:P.pressureDefaultPa,needleAngleDeg:0,needleVelocityDegS:0,
  anchorDeg:3.2,separationMM:154,temperatureC:20,headTemperatureC:20,sourceVoltageV:0,pulseStartS:-1,
  referenceAngleDeg:15,
  opticalReference:0,meterReference:0,channel:0,timebaseIndex:1,timebaseS:1,
  cursorFraction:0,gainIndex:2,voltsPerDiv:1,scopeOffsetV:0,scope:newScope(),meterRawA:0,opticalRawV:0,
  winding:{current:currentSettingA/P.currentPitchA,azimuth:azimuthDeg/P.azimuthPitchDeg,
   pressure:P.pressureDefaultPa/P.pressurePitchPa,referenceAngle:7.5,spacing:7,optical:0,meter:0,channel:0,timebase:1,cursor:0,gain:2,offset:0}};
 state.currentA=periodTargetCurrent(state,device);state.sourceVoltageV=P.coilResistanceOhm*state.currentA;
 const b=axialField(device.fieldUT,device.declinationDeg,azimuthDeg,state.currentA,device.coilSkewDeg,.154);
 state.needleAngleDeg=deg(Math.atan2(b.x,b.y));refreshReadings(state,device);
 let destroyed=false;
 const alive=()=>{if(destroyed)throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active')throw Error('Session ended');};
 function turn(id,turns){
  active();number(turns,-20,20,'turns');
  if(id==='current'){
   state.currentSettingA=clamp(state.currentSettingA+turns*P.currentPitchA,0,P.currentMaxA);
   state.winding.current=state.currentSettingA/P.currentPitchA;
  }else if(id==='azimuth'){
   const v=clamp(state.azimuthDeg+turns*P.azimuthPitchDeg,P.azimuthMinDeg,P.azimuthMaxDeg);
   state.needleAngleDeg-=v-state.azimuthDeg;
   state.azimuthDeg=v;state.winding.azimuth=v/P.azimuthPitchDeg;
  }else if(id==='pressure'){
   state.pressurePa=clamp(state.pressurePa+turns*P.pressurePitchPa,P.pressureMinPa,P.pressureMaxPa);
   state.winding.pressure=state.pressurePa/P.pressurePitchPa;
  }else if(id==='spacing'){
   state.separationMM=clamp(state.separationMM+turns*2,140,160);
   state.winding.spacing=(state.separationMM-140)/2;
  }else if(id==='referenceAngle'){
   state.referenceAngleDeg=clamp(state.referenceAngleDeg+turns*2,-20,20);
   state.winding.referenceAngle=state.referenceAngleDeg/2;
  }else if(id==='cursor'){
   state.cursorFraction=clamp(state.cursorFraction+turns*.1,0,1);
   state.winding.cursor=state.cursorFraction*10;
  }else if(id==='offset'){
   state.scopeOffsetV=clamp(state.scopeOffsetV+turns*.1,-3,3);
   state.winding.offset=state.scopeOffsetV/.1;
  }else if(['optical','meter','channel','timebase','gain'].includes(id)){
   const key={optical:'opticalReference',meter:'meterReference',channel:'channel',timebase:'timebaseIndex',gain:'gainIndex'}[id];
   state[key]=clamp(Math.round(state[key]+turns),0,{optical:3,meter:3,channel:1,timebase:3,gain:2}[id]);
   state.winding[id]=state[key];
   if(id==='timebase')state.timebaseS=[.5,1,2,5][state.timebaseIndex];
   if(id==='gain')state.voltsPerDiv=[.25,.5,1][state.gainIndex];
  }else return false;
  refreshReadings(state,device);return true;
 }
 function press(id){
  active();
  if(id==='power')state.power=!state.power;
  else if(id==='reverse')state.polarity*=-1;
  else if(id==='damper')state.damper=!state.damper;
  else if(id==='arm')triggerScope(state);
  else if(id==='pulse'){
   if(state.t-state.pulseStartS<P.pulseDurationS)return false;
   state.pulseStartS=state.t;
  }else return false;
  refreshReadings(state,device);return true;
 }
 function advance(seconds){
  active();number(seconds,0,120,'seconds');advancePeriod(state,seconds,device);refreshReadings(state,device);
 }
 function read(){alive();return periodReading(state);}
 function answer(a){
  active();keys(a,['action','field'],'answer');
  if(a.action!=='answer')throw Error('Invalid answer action');
  const field=number(a.field,-Number.MAX_VALUE,Number.MAX_VALUE,'field');
  const correct=Math.abs(field-device.fieldUT)<=Math.max(G.toleranceAbsUT,G.toleranceRel*device.fieldUT);
  state.result={correct,submitted:{field},checks:{field:correct}};
  state.phase=correct?'success':'failed';return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
