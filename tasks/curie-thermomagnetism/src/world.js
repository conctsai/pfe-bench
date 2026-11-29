import {common,keys,number} from '../shared/validate.js';
import {G} from './geometry.js';
import {CAL,clamp,quantize,makeSpecimen,pickupComplex,settle,meterReading,coldTemperature,contactGain} from './physics.js';

export function createWorld(config) {
 const seed=common(config,'curie-thermomagnetism');
 const instrument=keys(config.instrument===undefined?{}:config.instrument,['variant'],'instrument');
 const variant=instrument.variant===undefined?(seed%2?'bench':'module'):instrument.variant;
 if(!['bench','module'].includes(variant)) throw Error('Invalid instrument.variant');
 const initial=keys(config.initial===undefined?{}:config.initial,
  ['setpointK','acAm','biasAm','heater','channel','range','temperatureK','trimW','phaseDeg','axialMM','contactMM'],'initial');
 const setting=(name,def,control)=>initial[name]===undefined?def:
  quantize(number(initial[name],control.min,control.max,'initial.'+name),control.quantum);
 const setpointK=setting('setpointK',360,G.controls.temperature);
 const acAm=setting('acAm',12,G.controls.excitation);
 const biasAm=setting('biasAm',24,G.controls.bias);
 const heater=initial.heater===undefined?false:initial.heater;
 if(typeof heater!=='boolean') throw Error('Invalid initial.heater');
 const channel=initial.channel===undefined?'sample':initial.channel;
 const range=initial.range===undefined?'fine':initial.range;
 if(!['sample','reference','calibration','quadrature'].includes(channel)) throw Error('Invalid initial.channel');
 if(!Object.hasOwn(CAL.ranges,range)) throw Error('Invalid initial.range');
 const temperature=initial.temperatureK===undefined?CAL.ambientK:
  number(initial.temperatureK,CAL.ambientK,760,'initial.temperatureK');

 // Specimen parameters are closure-private, never copied to a screen or snapshot.
 const specimen=makeSpecimen(seed);
 const trimW=setting('trimW',0,G.controls.trim),phaseDeg=setting('phaseDeg',38,G.controls.phase);
 const axialMM=setting('axialMM',12.6,G.controls.axial);
 const contactMM=setting('contactMM',10,G.controls.contact);
 const state={phase:'active',action_index:0,clicks:[],result:null,variant,t:0,
  setpointK,acAm,biasAm,heater,channel,range,
  trimW,phaseDeg,axialMM,contactMM,screwMM:axialMM,sensor:'top',polarity:1,
  blockTopK:temperature,blockBottomK:temperature,sampleTopK:temperature,sampleBottomK:temperature,
  coilK:CAL.ambientK+.18*(temperature-CAL.ambientK),coldK:CAL.ambientK,
  probeTopK:temperature,probeBottomK:temperature,meterX:0,meterY:0,
  windingMM:0,winding:{}
 };
 const cold=coldTemperature(state);
 state.probeTopK=cold+contactGain(contactMM,0)*(temperature-cold);
 state.probeBottomK=cold+contactGain(contactMM,1)*(temperature-cold);
 [state.meterX,state.meterY]=pickupComplex(state,specimen);
 for(const [id,c] of Object.entries(G.controls))state.winding[id]=
  (({temperature:setpointK,excitation:acAm,bias:biasAm,trim:trimW,phase:phaseDeg,axial:axialMM,contact:contactMM,winding:0})[id]-c.min)/c.pitch;
 let destroyed=false;
 const alive=()=>{if(destroyed) throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active') throw Error('Session ended');};
 const fields={temperature:'setpointK',excitation:'acAm',bias:'biasAm',trim:'trimW',phase:'phaseDeg',axial:'screwMM',contact:'contactMM',winding:'windingMM'};

 function turn(id,turns) {
  active(); number(turns,-20,20,'turns');
  if(!Object.hasOwn(fields,id)) return false;
  const c=G.controls[id], key=fields[id];
  // A spring contact opens the excitation circuit before the winding slide moves.
  if(id==='excitation'&&state.windingMM>0)return false;
  state[key]=quantize(clamp(state[key]+turns*c.pitch,c.min,c.max),c.quantum);
  state.winding[id]=(state[key]-c.min)/c.pitch;
  if(id==='axial'){
   // A captive lead screw takes up 0.35 mm of lash before the carriage moves.
   state.axialMM=clamp(state.axialMM,state.screwMM-CAL.backlashMM/2,state.screwMM+CAL.backlashMM/2);
   state.axialMM=clamp(state.axialMM,-CAL.travelMM,CAL.travelMM);
  }
  return true;
 }
 function press(id) {
  active();
  if(id==='heater') state.heater=!state.heater;
  else if(id==='channel') state.channel=({sample:'reference',reference:'calibration',calibration:'quadrature',quadrature:'sample'})[state.channel];
  else if(id==='range') state.range=state.range==='fine'?'wide':'fine';
  else if(id==='sensor')state.sensor=({top:'bottom',bottom:'cold',cold:'short',short:'top'})[state.sensor];
  else if(id==='polarity')state.polarity=-state.polarity;
  else return false;
  // Electrical switching does not bypass the lock-in's real settling time.
  return true;
 }
 function advance(seconds) {
  active(); number(seconds,0,120,'seconds');
  settle(state,seconds,specimen);
 }
 function read() {alive();return meterReading(state,specimen);}
 function answer(action) {
  active(); keys(action,['action','temperature'],'answer');
  if(action.action!=='answer') throw Error('Invalid answer action');
  // All finite numbers are graded, including physically impossible submissions.
  const temperature=number(action.temperature,-Number.MAX_VALUE,Number.MAX_VALUE,'temperature');
  const correct=Math.abs(temperature-specimen.curieK)<=G.publicCalibration.temperatureToleranceK;
  state.result={correct,submitted:{temperature},checks:{temperature:correct}};
  state.phase=correct?'success':'failed';
  return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
