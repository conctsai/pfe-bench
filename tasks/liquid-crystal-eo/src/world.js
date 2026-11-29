import {common,keys,number} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp,quantize,equilibriumOrder,receiverTransmittance,receiverPower,loadPhotocurrent,staticMeterOutput,cellVoltageRMS,settle,meterReading,thresholdVoltage} from './physics.js';

export function createWorld(config) {
 const seed=common(config,'liquid-crystal-eo');
 const instrument=config.instrument??{};
 keys(instrument,['variant'],'instrument');
 const variant=instrument.variant??(seed%2?'bench':'module');
 if(!['bench','module'].includes(variant))throw Error('Invalid instrument.variant');
 const initial=config.initial??{};
 keys(initial,['voltageV','analyzerDeg','power','shutterOpen'],'initial');
 let r=seed>>>0;
 const random=()=>{
  r=(r+0x6d2b79f5)>>>0;
  let x=r; x=Math.imul(x^(x>>>15),x|1);
  x^=x+Math.imul(x^(x>>>7),x|61);
  return ((x^(x>>>14))>>>0)/4294967296;
 };
 // Material, optical gain and dark current are specimen-private, not reference inputs.
 const specimen=Object.freeze({elasticPN:8+8*random(),dielectric:6+7*random(),
  leakage:.004+.012*random(),gainUA:30+30*random(),darkUA:.10+.45*random()});
 const v=initial.voltageV===undefined?0:number(initial.voltageV,0,8,'initial.voltageV');
 const a=initial.analyzerDeg===undefined?25+40*random()
  :number(initial.analyzerDeg,0,90,'initial.analyzerDeg');
 const power=initial.power===undefined?false:initial.power;
 const shutterOpen=initial.shutterOpen===undefined?true:initial.shutterOpen;
 if(typeof power!=='boolean'||typeof shutterOpen!=='boolean')throw Error('Invalid initial switch');
 const voltageSetV=quantize(v,G.voltageResolution),analyzerDeg=quantize(a,G.angleResolution);
 const sourceV=power?voltageSetV:0;
 const outputMV=staticMeterOutput(sourceV,analyzerDeg,specimen,power&&shutterOpen);
 const initialOrder=equilibriumOrder(cellVoltageRMS(sourceV),specimen);
 const state={phase:'active',action_index:0,clicks:[],result:null,variant,t:0,
  power,shutterOpen,voltageSetV,analyzerDeg,sourceV,
  order:initialOrder,outputMV,meanSquareMV2:outputMV**2,
  couplingMemoryUA:power&&shutterOpen?loadPhotocurrent(specimen.gainUA*receiverTransmittance(initialOrder,analyzerDeg,specimen)):0,
  opticalFraction:receiverTransmittance(initialOrder,analyzerDeg,specimen),
  windowFraction:receiverPower(initialOrder,specimen,analyzerDeg),
  lowMV:null,highMV:null,message:power?'LOG RMS / STORES EMPTY':'STANDBY',
  winding:{drive:voltageSetV/G.voltagePitch,analyzer:analyzerDeg/G.anglePitch}};
 let destroyed=false;
 const alive=()=>{if(destroyed)throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active')throw Error('Session ended');};
 const clearCalibration=()=>{state.lowMV=null;state.highMV=null;};
 function turn(id,turns) {
  active(); number(turns,-20,20,'turns');
  if(id==='drive') {
   state.voltageSetV=quantize(clamp(state.voltageSetV+turns*G.voltagePitch,0,8),G.voltageResolution);
   state.winding.drive=state.voltageSetV/G.voltagePitch;
  } else if(id==='analyzer') {
   const next=quantize(clamp(state.analyzerDeg+turns*G.anglePitch,0,90),G.angleResolution);
   if(next!==state.analyzerDeg) {clearCalibration();state.message='ANGLE CHANGED / STORES EMPTY';}
   state.analyzerDeg=next; state.winding.analyzer=next/G.anglePitch;
   state.opticalFraction=receiverTransmittance(state.order,next,specimen);
   state.windowFraction=receiverPower(state.order,specimen,next);
  } else return false;
  return true;
 }
 function press(id) {
  active();
  if(id==='power') {
   state.power=!state.power;
   if(!state.power)clearCalibration();
   state.message=state.power?'RMS / POWER ON':'STANDBY';
  } else if(id==='shutter') {
   state.shutterOpen=!state.shutterOpen;
   state.message=state.shutterOpen?'LIGHT OPEN':'SHUTTER CLOSED';
  } else if((id==='low'||id==='high')&&state.power) {
   const measured=meterReading(state).outputMV;
   if(id==='low') {state.lowMV=measured;state.highMV=null;}
   else state.highMV=measured;
   state.message=id==='low'?'RMS LOW STORED':'RMS HIGH STORED';
  } else return false;
  return true;
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');
  settle(state,seconds,specimen);state.t+=seconds;
 }
 function read() {alive();return {...meterReading(state),message:state.message};}
 function answer(action) {
  active();keys(action,['action','v10','v90'],'answer');
  if(action.action!=='answer')throw Error('Invalid answer action');
  const v10=number(action.v10,-Number.MAX_VALUE,Number.MAX_VALUE,'v10');
  const v90=number(action.v90,-Number.MAX_VALUE,Number.MAX_VALUE,'v90');
  const checks={v10:Math.abs(v10-thresholdVoltage(.10,specimen))<=G.answerToleranceV,
   v90:Math.abs(v90-thresholdVoltage(.90,specimen))<=G.answerToleranceV};
  const correct=checks.v10&&checks.v90;
  state.result={correct,submitted:{v10,v90},checks};
  state.phase=correct?'success':'failed';
  return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
