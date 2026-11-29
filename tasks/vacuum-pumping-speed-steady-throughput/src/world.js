import {common, keys, number} from '../shared/validate.js';
import {G, layoutFor, chamberVolumeL} from './geometry.js';
import {clamp, evolve, chamberSpeed, quantized} from './physics.js';

export function createWorld(config) {
 const seed=common(config,'vacuum-pumping-speed');
 const instrument=keys(config.instrument===undefined?{}:config.instrument,['variant'],'instrument');
 const variant=instrument.variant===undefined?(seed%2?'bench':'module'):instrument.variant;
 if (!['bench','module'].includes(variant)) throw Error('Invalid variant');
 const l=layoutFor(variant);
 const initial=keys(config.initial===undefined?{}:config.initial,['pressurePa','gaugePa','pump','valve','inlet','clockS'],'initial');
 const initNumber=(name,fallback,lo,hi)=>initial[name]===undefined?fallback:number(initial[name],lo,hi,'initial.'+name);
 const pressure=initNumber('pressurePa',variant==='bench'?48:52,0,90);
 const gauge=initNumber('gaugePa',pressure,0,100);
 const pump=initial.pump===undefined?false:initial.pump;
 if (typeof pump!=='boolean') throw Error('Invalid initial.pump');
 let rng=seed>>>0;
 function random() {
  rng=(rng+0x6d2b79f5)>>>0;
  let x=rng; x=Math.imul(x^(x>>>15),x|1); x^=x+Math.imul(x^(x>>>7),x|61);
  return ((x^(x>>>14))>>>0)/4294967296;
 }
 // Unknown gas/pump state stays closure-private; motion records contain only
 // actual public mechanical commands, never synthetic measurement traces.
 const device=Object.freeze({
  volumeL:chamberVolumeL(variant), gaugeTauS:l.gaugeTauS,
  pumpLps:(variant==='bench'?.80:.48)+.55*random(),
  lineLps:(variant==='bench'?.95:.60)+.70*random(),
  backgroundQ:.06+.14*random(), inletMaxQ:l.inletMaxQ
 });
 let gas={pressure,gauge}, destroyed=false;
 const state={
  phase:'active',action_index:0,clicks:[],result:null,variant,
  pump, valve:initNumber('valve',0,0,1), inlet:initNumber('inlet',0,0,1),
  clockS:initNumber('clockS',0,0,9000), elapsedS:0,
  winding:{valve:0,inlet:0},mechanicalMotion:{initialTurns:{},events:[]}
 };
 state.winding.valve=state.valve/G.valvePitch;
 state.winding.inlet=state.inlet/G.inletPitch;
 state.mechanicalMotion.initialTurns={...state.winding};
 function alive() { if (destroyed) throw Error('World destroyed'); }
 function active() { alive(); if (state.phase!=='active') throw Error('Session ended'); }
 function read() {
  alive();
  const overload=gas.gauge>G.pressureMaxPa;
  const pressurePa=overload?null:quantized(gas.gauge,G.pressureQuantumPa,G.pressureDigits);
  const timeS=quantized(state.clockS,G.timeQuantumS,G.timeDigits);
  return {
   pressurePa, pressureText:overload?'OL >100':pressurePa.toFixed(G.pressureDigits), overload,
   timeS,timeText:timeS.toFixed(G.timeDigits),
   pump:state.pump,valvePct:quantized(100*state.valve,.1,1),inletPct:quantized(100*state.inlet,.1,1),
   volumeL:Number(device.volumeL.toFixed(3)), markedPa:G.markedPa,
   gaugeTauS:l.gaugeTauS,pressureQuantumPa:G.pressureQuantumPa,
  };
 }
 function turn(id,turns) {
  active(); number(turns,-20,20,'turns');
  if (!['valve','inlet'].includes(id)) return false;
  const pitch=id==='valve'?G.valvePitch:G.inletPitch, from=state.winding[id];
  state[id]=clamp(state[id]+turns*pitch,0,1);
  state.winding[id]=state[id]/pitch;
  state.mechanicalMotion.events.push({step:state.action_index,id,kind:'turn',fromTurns:from,toTurns:state.winding[id]});
  return true;
 }
 function press(id) {
  active();
  if (id==='pump') state.pump=!state.pump;
  else if (id==='zero') state.clockS=0;
  else return false;
  // A press is a full plunger stroke and spring return, not a held button.
  // Its whole path is checked even though the rendered endpoint is released.
  state.mechanicalMotion.events.push({step:state.action_index,id,kind:'press',pathMm:[0,G.mechanics.button.strokeMm,0]});
  return true;
 }
 function advance(seconds) {
  active(); number(seconds,0,120,'seconds');
  gas=evolve(gas.pressure,gas.gauge,seconds,state,device);
  state.clockS+=seconds; state.elapsedS+=seconds;
 }
 function answer(action) {
  active(); keys(action,['action','speed'],'answer');
  if (action.action!=='answer') throw Error('Invalid answer action');
  const speed=number(action.speed,-Number.MAX_VALUE,Number.MAX_VALUE,'speed');
  const target=chamberSpeed(G.markedPa,1,device,true);
  const ok=Math.abs(speed-target)<=Math.max(G.acceptanceAbsoluteLps,G.acceptanceRelative*target);
  state.result={correct:ok,submitted:{speed},checks:{speed:ok}};
  state.phase=ok?'success':'failed';
  return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
