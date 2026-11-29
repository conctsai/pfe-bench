import {common,keys,number} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp,quantize,steadyPhasor,settlePhasor,phasorReading} from './physics.js';

export function createWorld(config) {
 const seed=common(config,'modulated-light-speed');
 const instrument=config.instrument===undefined?{}:config.instrument;
 keys(instrument,['variant'],'instrument');
 const variant=instrument.variant??(seed%2?'bench':'module');
 if (!['bench','module'].includes(variant)) throw Error('Invalid instrument.variant');
 const maxMm=G.layouts[variant].cell.maxMm;
 const initial=config.initial===undefined?{}:config.initial;
 keys(initial,['xMm','frequencyMHz','power'],'initial');
 const xMm=initial.xMm===undefined?80:number(initial.xMm,G.travel.minMm,maxMm,'initial.xMm');
 const frequencyMHz=initial.frequencyMHz===undefined?40:
  quantize(number(initial.frequencyMHz,G.frequency.minMHz,G.frequency.maxMHz,'initial.frequencyMHz'),G.frequency.resolutionMHz);
 const power=initial.power===undefined?false:initial.power;
 if (typeof power!=='boolean') throw Error('Invalid initial.power');

 let rng=seed>>>0;
 function random() {
  rng=(rng+0x6d2b79f5)>>>0;
  let t=rng; t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61);
  return ((t^(t>>>14))>>>0)/4294967296;
 }
 // Unknown medium and electronic delays are closure-private, never a readout.
 const medium=Object.freeze({speedMps:(1.78+.55*random())*1e8,
  fixedDelayNs:2+4*random(),offsetDeg:360*random(),attenuationPm:.24+.46*random()});
 const state={phase:'active',action_index:0,clicks:[],result:null,
  variant,xMm,frequencyMHz,power,relative:false,held:null,timeS:0,
  winding:{path:(xMm-G.travel.minMm)/G.travel.pitchMm,frequency:(frequencyMHz-G.frequency.minMHz)/G.frequency.pitchMHz}};
 let phasor=steadyPhasor(xMm,frequencyMHz,power,medium),zeroDeg=null,destroyed=false;
 const target=()=>steadyPhasor(state.xMm,state.frequencyMHz,state.power,medium);
 const alive=()=>{if(destroyed)throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active')throw Error('Session ended');};
 function setPath(x) {
  state.xMm=clamp(x,G.travel.minMm,maxMm);
  state.winding.path=(state.xMm-G.travel.minMm)/G.travel.pitchMm;
 }
 function turn(id,turns) {
  active(); number(turns,-20,20,'turns');
  if(id==='path')setPath(state.xMm+turns*G.travel.pitchMm);
  else if(id==='frequency') {
   state.frequencyMHz=quantize(clamp(state.frequencyMHz+turns*G.frequency.pitchMHz,G.frequency.minMHz,G.frequency.maxMHz),G.frequency.resolutionMHz);
   state.winding.frequency=(state.frequencyMHz-G.frequency.minMHz)/G.frequency.pitchMHz;
  } else return false;
  return true;
 }
 function read() {
  alive();
  return {...phasorReading(phasor,target(),state.power,zeroDeg),
   xMm:Number(quantize(state.xMm,G.travel.resolutionMm).toFixed(1)),
   frequencyMHz:Number(state.frequencyMHz.toFixed(2))};
 }
 function press(id) {
  active();
  if(id==='power') {state.power=!state.power;zeroDeg=null;state.relative=false;}
  else if(id==='zero') {
   const r=read();
   if(state.relative) {zeroDeg=null;state.relative=false;}
   else if(r.locked) {zeroDeg=r.phaseDeg;state.relative=true;}
   else return false;
  } else return false;
  return true;
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');
  phasor=settlePhasor(phasor,target(),seconds);state.timeS+=seconds;
 }
 function pick(id) {active();if(id!=='carriage')return false;state.held=id;return true;}
 function move(delta) {
  active();if(state.held!=='carriage')return false;
  delta.forEach((v,i)=>number(v,-1000,1000,'translation '+i));setPath(state.xMm+delta[0]);return true;
 }
 function release() {active();state.held=null;}
 function rotate() {active();return false;} // Keyed linear carriage cannot rotate.
 function answer(action) {
  active();keys(action,['action','speed'],'answer');
  if(action.action!=='answer')throw Error('Invalid answer action');
  const speed=number(action.speed,-Number.MAX_VALUE,Number.MAX_VALUE,'speed');
  const ok=Math.abs(speed-medium.speedMps)<=G.toleranceRelative*medium.speedMps;
  state.result={correct:ok,submitted:{speed},checks:{speed:ok}};
  state.phase=ok?'success':'failed';return structuredClone(state.result);
 }
 return {state,turn,press,advance,pick,move,release,rotate,read,answer,destroy(){destroyed=true;}};
}
