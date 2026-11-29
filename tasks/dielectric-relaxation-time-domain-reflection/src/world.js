import {common, keys, number} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp, quantize, bridgeTarget, settleBridge, screenReading, mechanicalSweep} from './physics.js';

export function createWorld(config) {
 const seed=common(config,'dielectric-relaxation');
 const instrument=config.instrument===undefined?{}:config.instrument;
 keys(instrument,['variant'],'instrument');
 const variant=instrument.variant===undefined?(seed%2?'bench':'module'):instrument.variant;
 if(!['bench','module'].includes(variant)) throw Error('Invalid instrument.variant');
 const initial=config.initial===undefined?{}:config.initial;
 keys(initial,['frequencyKHz','gapMm','power'],'initial');
 const frequencyKHz=quantize(initial.frequencyKHz===undefined ? .5 :
  number(initial.frequencyKHz,G.frequencyMinKHz,G.frequencyMaxKHz,'initial.frequencyKHz'),G.frequencyQuantumKHz);
 const gapMm=initial.gapMm===undefined?10:number(initial.gapMm,0,G.mechanics.gapMax,'initial.gapMm');
 const power=initial.power===undefined?false:initial.power;
 if(typeof power!=='boolean') throw Error('Invalid initial.power');
 let rng=seed>>>0;
 const random=()=>{
  rng=(rng+0x6d2b79f5)>>>0;
  let x=rng; x=Math.imul(x^(x>>>15),x|1);
  x^=x+Math.imul(x^(x>>>7),x|61);
  return ((x^(x>>>14))>>>0)/4294967296;
 };
 // No specimen parameter, target or unquantized bridge signal is in state.
 const specimen=Object.freeze({tauS:(18+62*random())*1e-6,
  epsInf:2.6+1.4*random(), deltaEps:12+12*random(), leakageS:(30+180*random())*1e-9});
 const state={phase:'active',action_index:0,clicks:[],result:null,
  variant,t:0,power,frequencyKHz,frequencyLog:Math.log10(frequencyKHz),gapMm,stableS:0,
  winding:{frequency:Math.log10(frequencyKHz/G.frequencyMinKHz)/G.logPitch,lift:-gapMm/G.mechanics.gapPitch}};
 let analog={capacitancePf:0,conductanceNS:0};
 let destroyed=false, maxPenetration=0, minClearance=Infinity;
 let latest;
 function alive() { if(destroyed) throw Error('World destroyed'); }
 function active() { alive(); if(state.phase!=='active') throw Error('Session ended'); }
 function recordGeometry(fromGap) {
  // Preserve both endpoints and the full rotating envelope of the accepted
  // movement. This runs on pose commits, never on an observation or frame.
  latest=mechanicalSweep(variant,fromGap,state.gapMm);
  maxPenetration=Math.max(maxPenetration,latest.penetrationMm);
  minClearance=Math.min(minClearance,latest.minimumClearanceMm);
 }
 function physicsReport() {
  alive();
  return {max_recorded_penetration:maxPenetration,penetration_unit:'mm',
   minimum_recorded_clearance_mm:minClearance,clearances_mm:{...latest.clearancesMm},
   upper_electrode_gap_mm:latest.clearancesMm.electrode_to_sample,
   scope:'mm; continuous electrode/stop-collar translation and full knurled-knob rotation envelopes. Rigid assembly joints and designed bearing fits are excluded. The power button is a stationary electrical control.'};
 }
 recordGeometry(gapMm); // The accepted initial pose is checked once.
 function changedPose(fromGap=state.gapMm) { state.stableS=0; recordGeometry(fromGap); }
 function turn(id,turns) {
  active(); number(turns,-20,20,'turns');
  if(id==='frequency') {
   const f=quantize(clamp(state.frequencyKHz*10**(turns*G.logPitch),G.frequencyMinKHz,G.frequencyMaxKHz),G.frequencyQuantumKHz);
   if(f!==state.frequencyKHz) {
    state.frequencyKHz=f; state.frequencyLog=Math.log10(f);
    state.winding.frequency=Math.log10(f/G.frequencyMinKHz)/G.logPitch;
    changedPose();
   }
  } else if(id==='lift') {
   // Right-hand screw: clockwise rotation seats the electrode.
   const fromGap=state.gapMm;
   const clamped=clamp(fromGap-turns*G.mechanics.gapPitch,0,G.mechanics.gapMax);
   const gap=clamped<1e-10?0:clamped;
   if(gap!==fromGap) {
    state.gapMm=gap;
    state.winding.lift=-gap/G.mechanics.gapPitch;
    changedPose(fromGap);
   }
  } else return false;
  return true;
 }
 function press(id) {
  active();
  if(id!=='power') return false;
  state.power=!state.power; state.stableS=0; return true;
 }
 function advance(seconds) {
  active(); number(seconds,0,120,'seconds');
  const target=state.power?bridgeTarget(state.frequencyKHz,specimen,state.gapMm):{capacitancePf:0,conductanceNS:0};
  analog=settleBridge(analog,target,seconds);
  state.t+=seconds; state.stableS+=seconds;
 }
 function read() { alive(); return screenReading(state,analog); }
 // Renderer audit only observes the same private, pose-updated accumulator.
 Object.defineProperty(read,'physicsReport',{value:physicsReport});
 function answer(action) {
  active(); keys(action,['action','tau'],'answer');
  if(action.action!=='answer') throw Error('Invalid answer action');
  const tau=number(action.tau,-Number.MAX_VALUE,Number.MAX_VALUE,'tau');
  const truth=specimen.tauS*1e6;
  const ok=Math.abs(tau-truth)<=Math.max(G.toleranceUs,G.toleranceRelative*truth);
  state.result={correct:ok,submitted:{tau},checks:{tau:ok},score:ok?1:0};
  state.phase=ok?'success':'failed';
  return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,physicsReport,
  pick:()=>false,move:()=>false,rotate:()=>false,release:()=>false,
  destroy(){destroyed=true;}};
}
