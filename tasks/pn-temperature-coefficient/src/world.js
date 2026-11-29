import {common,keys,number} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp,quantize,equilibriumSource,coefficientMVK,evolve,meterReading,thermoelectricMV} from './physics.js';

export function createWorld(config) {
 const seed=common(config,'pn-temperature-coefficient');
 const instrument=config.instrument??{};
 keys(instrument,['variant'],'instrument');
 const variant=instrument.variant??(seed%2?'bench':'module');
 if(!['bench','module'].includes(variant))throw Error('Invalid instrument.variant');
 const initial=config.initial===undefined?{}:config.initial;
 keys(initial,['temperatureC','currentMA','bathC','power'],'initial');
 const setting=(name,range,fallback)=>initial[name]===undefined?fallback:
  quantize(number(initial[name],range.min,range.max,'initial.'+name),range.quantum);
 // Default specimen is handed over during a real warm-up, not isothermal.
 // An explicit bathC remains an isothermal snapshot, as in the original API.
 const prepared=initial.bathC===undefined;
 const temperatureC=setting('temperatureC',G.temperature,46);
 const currentMA=setting('currentMA',G.current,.25);
 const bathC=prepared?28:number(initial.bathC,20,70,'initial.bathC');
 const power=initial.power===undefined?true:initial.power;
 if(typeof power!=='boolean')throw Error('Invalid initial.power');

 // Device parameters, including the grading derivative, stay closure-private.
 let r=seed>>>0;
 function random() {
  r=(r+0x6d2b79f5)>>>0;
  let t=Math.imul(r^(r>>>15),r|1);
  t^=t+Math.imul(t^(t>>>7),t|61);
  return ((t^(t>>>14))>>>0)/4294967296;
 }
 const device=Object.freeze({
  ideality:1.01+.12*random(),IsA:10**(-13+2.1*random()),
  activationEV:1.04+.095*random(),exponent:2.8+.4*random(),
  seriesOhm:.6+2.4*random(),alpha:.002+.002*random(),
  thermalResistance:8+5*random(),junctionTau:6+3*random(),sensorTau:11+5*random()
 });
 const initialCircuit=equilibriumSource(power?currentMA/1000:0,bathC+273.15,device);
 const {junctionC,shuntC,currentA,diodeA,voltageV}=initialCircuit;
 const state={phase:'active',action_index:0,clicks:[],result:null,variant,t:0,
  temperatureC,currentMA,power,bathC,sensorC:bathC,
  referenceMV:0,sensitivity:0,inputMode:0,
  junctionC,shuntC,currentA,diodeA,forceMV:1000*voltageV,
  meterMV:1000*voltageV+thermoelectricMV(junctionC),
  winding:{temperature:(temperatureC-G.temperature.min)/G.temperature.pitch,
   current:(currentMA-G.current.min)/G.current.pitch,
   reference:-G.reference.min/G.reference.pitch,sensitivity:0,input:0}};
 // Pre-session history: equilibrium at 28 C, then 80 s at the selected SET.
 // This is the same ODE used by public wait; it consumes no RNG draws.
 // The acquisition clock starts at handover. Explicit bath snapshots skip it.
 if(prepared)evolve(state,80,device);
 let destroyed=false;
 const alive=()=>{if(destroyed)throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active')throw Error('Session ended');};
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  const controls={temperature:'temperatureC',current:'currentMA',reference:'referenceMV',sensitivity:'sensitivity',input:'inputMode'};
  if(!Object.hasOwn(controls,id))return false;
  const range=G[id],key=controls[id];
  state[key]=quantize(clamp(state[key]+turns*range.pitch,range.min,range.max),range.quantum);
  state.winding[id]=(state[key]-range.min)/range.pitch;
  return true;
 }
 function press(id) {
  active();if(id!=='power')return false;
  state.power=!state.power;return true;
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');
  evolve(state,seconds,device);state.t+=seconds;
 }
 function read(){alive();return meterReading(state);}
 function answer(action) {
  active();keys(action,['action','coefficient'],'answer');
  if(action.action!=='answer')throw Error('Expected answer action');
  const coefficient=number(action.coefficient,-Number.MAX_VALUE,Number.MAX_VALUE,'coefficient');
  const expected=coefficientMVK(G.markedMA/1000,G.markedC+273.15,device);
  const correct=Math.abs(coefficient-expected)<=G.toleranceMVK;
  state.result={correct,submitted:{coefficient},checks:{coefficient:correct}};
  state.phase=correct?'success':'failed';
  return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
