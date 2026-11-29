import {common,keys,number} from '../shared/validate.js';
import {G} from './geometry.js';
import {bridgeNodes,clamp,quantize} from './physics.js';
import {INPUT_MODES,detectorEnergyMV2,settleEnergy,detectorDisplay} from './detector-physics.js';
export function createWorld(config) {
 const seed=common(config,'schering-bridge');
 const instrument=config.instrument===undefined?{}:config.instrument;
 keys(instrument,['variant'],'instrument');
 const variant=instrument.variant===undefined?(seed%2?'bench':'module'):instrument.variant;
 if(!['bench','module'].includes(variant))throw Error('Invalid variant');
 const initial=config.initial===undefined?{}:config.initial;
 keys(initial,['r3Ohm','c4NF','power','range','inputMode','specimenMode','residualOhm','armPF','guardMode','guardOhm','guardPF','noiseRMSMV'],'initial');
 const initialControl=(key,spec,fallback)=>quantize(initial[key]===undefined?fallback:number(initial[key],spec.min,spec.max,'initial.'+key),spec.quantum);
 const power=initial.power===undefined?false:initial.power,range=initial.range===undefined?'coarse':initial.range;
 const inputMode=initial.inputMode===undefined?'signal':initial.inputMode;
 const specimenMode=initial.specimenMode===undefined?'dut':initial.specimenMode;
 const guardMode=initial.guardMode===undefined?'return':initial.guardMode;
 if(typeof power!=='boolean')throw Error('Invalid initial.power');
 if(typeof range!=='string'||!Object.hasOwn(G.ranges,range))throw Error('Invalid initial.range');
 if(!INPUT_MODES.includes(inputMode))throw Error('Invalid initial.inputMode');
 if(!['dut','check'].includes(specimenMode))throw Error('Invalid initial.specimenMode');
 if(!['return','source'].includes(guardMode))throw Error('Invalid initial.guardMode');
 // Stable fixture values; none consume a specimen RNG draw or enter read().
 const arm=Object.freeze({seriesOhm:initial.residualOhm===undefined?7.5:number(initial.residualOhm,0,12,'initial.residualOhm'),
  parallelPF:initial.armPF===undefined?820:number(initial.armPF,0,1200,'initial.armPF')});
 const fixture=Object.freeze({ohm:initial.guardOhm===undefined?4.7e6:number(initial.guardOhm,2e6,20e6,'initial.guardOhm'),
  parallelPF:initial.guardPF===undefined?680:number(initial.guardPF,0,1000,'initial.guardPF')});
 // Incoherent input-amplifier noise integrates as electrical energy.
 // It remains with the buffer grounded; it is never removed by the instrument.
 let noiseSeed=(seed^0x192bad67)>>>0;noiseSeed=(Math.imul(noiseSeed,1664525)+1013904223)>>>0;
 const noiseRMSMV=number(initial.noiseRMSMV??(.11+.06*noiseSeed/4294967296),0,.3,'noiseRMSMV');
 const check=Object.freeze({capacitanceNF:G.checkNF,seriesOhm:G.checkTanDelta/(2*Math.PI*G.frequencyHz*G.checkNF*1e-9)});
 // The intrinsic DUT and ORIGINAL two-draw generator remain unchanged.
 let rng=seed>>>0;
 function random() {
  rng=(rng+0x6d2b79f5)>>>0;let x=rng;
  x=Math.imul(x^(x>>>15),x|1);x^=x+Math.imul(x^(x>>>7),x|61);
  return ((x^(x>>>14))>>>0)/4294967296;
 }
 const capacitanceNF=10.5+17*random(),tanDelta=.012+.043*random();
 const specimen=Object.freeze({capacitanceNF,seriesOhm:tanDelta/(2*Math.PI*G.frequencyHz*capacitanceNF*1e-9)});
 const state={phase:'active',action_index:0,clicks:[],result:null,variant,t:0,
  r3Ohm:initialControl('r3Ohm',G.r3,variant==='bench'?850:620),c4NF:initialControl('c4NF',G.c4,variant==='bench'?1:9),
  power,range,inputMode,specimenMode,guardMode,winding:{r3:0,c4:0},display:null};
 // In CHECK the two-pole transfer opens both DUT electrodes. Thus its guard
 // branch is isolated too, rather than silently left loading the source.
 const detectorTarget=()=>detectorEnergyMV2(bridgeNodes(state.specimenMode==='dut'?specimen:check,
  state.r3Ohm,state.c4NF,state.power,arm,state.specimenMode==='dut'?{...fixture,mode:state.guardMode}:null).difference,state.power,state.inputMode)+(state.power?noiseRMSMV**2:0);
 let filteredMV2=detectorTarget(),destroyed=false;
 function alive(){if(destroyed)throw Error('World destroyed');}
 function active(){alive();if(state.phase!=='active')throw Error('Session ended');}
 function sync() {
  state.winding.r3=(state.r3Ohm-G.r3.min)/G.r3.pitch;state.winding.c4=(state.c4NF-G.c4.min)/G.c4.pitch;
  state.display={...detectorDisplay(filteredMV2,state.power,state.range),power:state.power,range:state.range,
   inputMode:state.inputMode,specimenMode:state.specimenMode,guardMode:state.guardMode,r3Ohm:state.r3Ohm,c4NF:state.c4NF,
   frequencyHz:G.frequencyHz,sourceVrms:G.sourceVrms,standardNF:G.standardNF,fixedOhm:G.fixedOhm,checkNF:G.checkNF,checkTanDelta:G.checkTanDelta};
 }
 sync();
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');if(!['r3','c4'].includes(id))return false;
  const spec=G[id],key=id==='r3'?'r3Ohm':'c4NF';
  state[key]=quantize(clamp(state[key]+turns*spec.pitch,spec.min,spec.max),spec.quantum);sync();return true;
 }
 function press(id) {
  active();
  if(id==='power')state.power=!state.power;
  else if(id==='range')state.range=state.range==='coarse'?'fine':'coarse';
  else if(id==='input')state.inputMode=state.inputMode==='signal'?'gnd':'signal';
  else if(id==='transfer')state.specimenMode=state.specimenMode==='dut'?'check':'dut';
  else if(id==='guard')state.guardMode=state.guardMode==='return'?'source':'return';
  else return false;
  sync();return true;
 }
 function advance(seconds) {active();number(seconds,0,120,'seconds');filteredMV2=settleEnergy(filteredMV2,detectorTarget(),seconds);state.t+=seconds;sync();}
 function read(){alive();return structuredClone(state.display);}
 function answer(action) {
  active();keys(action,['action','capacitance','tanDelta'],'answer');
  if(action.action!==undefined&&action.action!=='answer')throw Error('Invalid answer action');
  const capacitance=number(action.capacitance,-Number.MAX_VALUE,Number.MAX_VALUE,'capacitance');
  const loss=number(action.tanDelta,-Number.MAX_VALUE,Number.MAX_VALUE,'tanDelta');
  const tol=G.tolerance;
  const checks={capacitance:Math.abs(capacitance-capacitanceNF)<=Math.max(tol.capacitanceNF,tol.capacitanceRelative*capacitanceNF),
   tanDelta:Math.abs(loss-tanDelta)<=Math.max(tol.tanAbsolute,tol.tanRelative*tanDelta)};
  const correct=checks.capacitance&&checks.tanDelta;state.result={correct,submitted:{capacitance,tanDelta:loss},checks};
  state.phase=correct?'success':'failed';return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
