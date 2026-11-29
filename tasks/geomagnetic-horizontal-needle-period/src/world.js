import {common,keys,number} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp,wrapDeg,equilibriumDeg,targetCurrent,settle,meterReading} from './physics.js';

export function createWorld(config) {
 const seed=common(config,'geomagnetic-horizontal');
 const instrument=config.instrument===undefined?{}:config.instrument;
 keys(instrument,['variant'],'instrument');
 const variant=instrument.variant===undefined?(seed%2?'bench':'module'):instrument.variant;
 if (!['bench','module'].includes(variant)) throw Error('Invalid instrument.variant');
 const initial=config.initial===undefined?{}:config.initial;
 keys(initial,['currentA','azimuthDeg','power','polarity'],'initial');
 const currentSettingA=initial.currentA===undefined?0:
  number(initial.currentA,G.currentMinA,G.currentMaxA,'initial.currentA');
 const azimuthDeg=initial.azimuthDeg===undefined?0:
  number(initial.azimuthDeg,G.azimuthMinDeg,G.azimuthMaxDeg,'initial.azimuthDeg');
 const power=initial.power===undefined?false:initial.power;
 const polarity=initial.polarity===undefined?1:initial.polarity;
 if (typeof power!=='boolean') throw Error('Invalid initial.power');
 if (polarity!==1 && polarity!==-1) throw Error('Invalid initial.polarity');
 // A site's horizontal field and bearing are not part of the public state/read API.
 let rng=seed>>>0;
 function random() {
  rng=(rng+0x6d2b79f5)>>>0;
  let x=rng; x=Math.imul(x^(x>>>15),x|1);
  x^=x+Math.imul(x^(x>>>7),x|61);
  return ((x^(x>>>14))>>>0)/4294967296;
 }
 const device=Object.freeze({fieldUT:23+21*random(),declinationDeg:-9+18*random(),
  currentGain:.984+.032*random(),reverseGain:.994+.012*random()});
 const state={phase:'active',action_index:0,clicks:[],result:null,variant,t:0,
  currentSettingA,currentA:0,azimuthDeg,power,polarity,
  needleAngleDeg:0,needleVelocityDegS:0,
  winding:{current:currentSettingA/G.currentPitchA,azimuth:azimuthDeg/G.azimuthPitchDeg}};
 state.currentA=targetCurrent(state,device);
 state.needleAngleDeg=equilibriumDeg(device.fieldUT,device.declinationDeg,
  azimuthDeg,state.currentA,variant);
 let destroyed=false;
 const alive=()=>{if(destroyed)throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active')throw Error('Session ended');};
 function turn(id,turns) {
  active(); number(turns,-20,20,'turns');
  if(id==='current') {
   state.currentSettingA=clamp(state.currentSettingA+turns*G.currentPitchA,G.currentMinA,G.currentMaxA);
   state.winding.current=state.currentSettingA/G.currentPitchA;
  } else if(id==='azimuth') {
   const a=clamp(state.azimuthDeg+turns*G.azimuthPitchDeg,G.azimuthMinDeg,G.azimuthMaxDeg);
   // Rotating the scale does not instantly rotate the freely pivoted magnetic dipole.
   state.needleAngleDeg=wrapDeg(state.needleAngleDeg-(a-state.azimuthDeg));
   state.azimuthDeg=a; state.winding.azimuth=a/G.azimuthPitchDeg;
  } else return false;
  return true;
 }
 function press(id) {
  active();
  if(id==='power')state.power=!state.power;
  else if(id==='reverse')state.polarity*=-1;
  else return false;
  return true;
 }
 function advance(seconds) {
  active(); number(seconds,0,120,'seconds');
  settle(state,seconds,device); state.t+=seconds;
 }
 function read() {alive();return meterReading(state);}
 function answer(a) {
  active();keys(a,['action','field'],'answer');
  if(a.action!=='answer')throw Error('Invalid answer action');
  const field=number(a.field,-Number.MAX_VALUE,Number.MAX_VALUE,'field');
  const correct=Math.abs(field-device.fieldUT)<=Math.max(G.toleranceAbsUT,G.toleranceRel*device.fieldUT);
  state.result={correct,submitted:{field},checks:{field:correct}};
  state.phase=correct?'success':'failed';
  return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
