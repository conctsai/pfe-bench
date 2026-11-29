import {common,keys,number,integer} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp,solvePower,settlePower,meterDisplay,pathGain} from './physics.js';

export function createWorld(config) {
 const seed=common(config,'fiber-attenuation');
 const instrument=config.instrument===undefined?{}:config.instrument;
 keys(instrument,['variant'],'instrument');
 const variant=instrument.variant??(seed%2?'bench':'module');
 if(!['bench','module'].includes(variant) || instrument.variant===null) throw Error('Invalid instrument.variant');
 const initial=config.initial===undefined?{}:config.initial;
 keys(initial,['source','connected','selector','alignX','alignY','driveDbm','range'],'initial');
 const bool=(key,fallback)=>{
  const v=initial[key]??fallback;
  if(typeof v!=='boolean' || initial[key]===null) throw Error('Invalid initial.'+key);
  return v;
 };
 const value=(key,fallback,lo,hi)=>initial[key]===undefined?fallback:number(initial[key],lo,hi,'initial.'+key);
 const range=initial.range??'200';
 if(!['200','20'].includes(range) || initial.range===null) throw Error('Invalid initial.range');
 const selector=initial.selector===undefined?0:integer(initial.selector,-1,1,'initial.selector');
 let randomState=seed>>>0;
 const random=()=>{
  randomState=(randomState+0x6d2b79f5)>>>0;
  let t=randomState;
  t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);
  return ((t^(t>>>14))>>>0)/4294967296;
 };
 // Unknowns and analog internal states are closure-private, not policy inputs.
 const device=Object.freeze({
  attenuationDbKm:1.8+2.2*random(),
  shortKm:.020,longKm:1.6+.2*Math.floor(5*random()),
  x0Mm:-.18+.36*random(),y0Mm:-.18+.36*random(),sigmaMm:.47+.08*random(),
  peakCoupling:.76+.12*random(),sourceScale:.93+.14*random(),
  darkUw:.08+.16*random(),meterGain:.985+.03*random()
 });
 const round=(v,d)=>Number(v.toFixed(d));
 const state={
  phase:'active',action_index:0,clicks:[],result:null,variant,t:0,
  source:bool('source',false),connected:bool('connected',false),selector,
  alignX:round(value('alignX',-.40,G.alignmentMin,G.alignmentMax),3),
  alignY:round(value('alignY',.30,G.alignmentMin,G.alignmentMax),3),
  driveDbm:round(value('driveDbm',-3,G.driveMinDbm,G.driveMaxDbm),2),range
 };
 let analog=solvePower(state,device),destroyed=false;
 const alive=()=>{if(destroyed) throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active') throw Error('Session ended');};
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  if(id==='alignX' || id==='alignY')
   state[id]=round(clamp(state[id]+turns*G.alignmentPitch,G.alignmentMin,G.alignmentMax),3);
  else if(id==='drive')
   state.driveDbm=round(clamp(state.driveDbm+turns*G.drivePitchDb,G.driveMinDbm,G.driveMaxDbm),2);
  else if(id==='route') state.selector=Math.round(clamp(state.selector+turns*6,-1,1));
  else return false;
  return true;
 }
 function press(id) {
  active();
  if(id==='source') state.source=!state.source;
  else if(id==='connect') state.connected=!state.connected;
  else if(id==='range') state.range=state.range==='200'?'20':'200';
  else return false;
  return true;
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');
  analog=settlePower(analog,state,device,seconds);state.t+=seconds;
 }
 function read() {
  alive();
  // Every numeric item here is actually painted on an LCD or calibration plate.
  return {
   ...meterDisplay(analog.detectorUw,state.range),
   source:state.source,connected:state.connected,selector:state.selector,
   driveDbm:round(state.driveDbm,2),alignX:round(state.alignX,3),alignY:round(state.alignY,3),
   wavelengthNm:G.wavelengthNm,shortKm:round(device.shortKm,3),longKm:round(device.longKm,3),
   commonLossDb:G.commonLossDb,portMismatchDb:G.portMismatchDb,
   lightOn:analog.sourceUw*pathGain(state,device)>.05
  };
 }
 function answer(action) {
  active();keys(action,['action','attenuation'],'answer');
  if(action.action!=='answer') throw Error('Invalid answer action');
  const attenuation=number(action.attenuation,-Number.MAX_VALUE,Number.MAX_VALUE,'attenuation');
  const correct=Math.abs(attenuation-device.attenuationDbKm)<=G.attenuationTolerance;
  state.result={correct,submitted:{attenuation},checks:{attenuation:correct}};
  state.phase=correct?'success':'failed';
  return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
