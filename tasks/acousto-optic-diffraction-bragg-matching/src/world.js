import {common, keys, number} from '../shared/validate.js';
import {G, layoutFor} from './geometry.js';
import {clamp, quantize, diffraction, scanDetector} from './physics.js';

export function createWorld(config) {
 const seed=common(config,'acousto-optic-diffraction');
 const instrument=keys(config.instrument??{},['variant'],'instrument');
 const variant=instrument.variant??(seed%2?'bench':'module');
 if(!['bench','module'].includes(variant)) throw Error('Invalid instrument.variant');
 const L=layoutFor(variant);
 let r=seed>>>0;
 function random() {
  r=(r+0x6d2b79f5)>>>0;
  let x=r; x=Math.imul(x^(x>>>15),x|1);
  x^=x+Math.imul(x^(x>>>7),x|61);
  return ((x^(x>>>14))>>>0)/4294967296;
 }
 // Generated crystal properties stay closure-private. No target in snapshots.
 const specimen=Object.freeze({speed:3300+1400*random(),originMm:(2*random()-1)*.35});
 const initial=keys(config.initial??{},['frequencyMHz','powerW','laser','rf','order'],'initial');
 function setting(key, fallback, spec) {
  return quantize(initial[key]===undefined?fallback
   :number(initial[key],spec.min,spec.max,'initial.'+key),spec.resolution);
 }
 function flag(key) {
  if(initial[key]!==undefined&&typeof initial[key]!=='boolean') throw Error('Invalid initial.'+key);
  return initial[key]??false;
 }
 const frequencyMHz=setting('frequencyMHz',36+48*random(),G.frequency);
 const powerW=setting('powerW',.3+.5*random(),G.amplitude);
 const order=initial.order??0;
 if(![-1,0,1].includes(order)) throw Error('Invalid initial.order');
 const laser=flag('laser'), rf=flag('rf');
 const state={phase:'active',action_index:0,clicks:[],result:null,variant,
  t:0,frequencyMHz,powerW,laser,rf,order,envelopeW:rf?powerW:0,
  buttonTravel:{laser:0,rf:0,order:0},
  winding:{frequency:(frequencyMHz-G.frequency.min)/G.frequency.pitch,
   amplitude:powerW/G.amplitude.pitch}};
 let destroyed=false, cacheKey=null, cached=null;
 function alive() { if(destroyed) throw Error('World destroyed'); }
 function active() { alive(); if(state.phase!=='active') throw Error('Session ended'); }
 function turn(id, turns) {
  active(); number(turns,-20,20,'turns');
  const spec=id==='frequency'?G.frequency:id==='amplitude'?G.amplitude:null;
  if(!spec) return false;
  const key=id==='frequency'?'frequencyMHz':'powerW';
  state[key]=quantize(clamp(state[key]+turns*spec.pitch,spec.min,spec.max),spec.resolution);
  state.winding[id]=(state[key]-(id==='frequency'?spec.min:0))/spec.pitch;
  return true;
 }
 function press(id) {
  active();
  if(id==='laser') state.laser=!state.laser;
  else if(id==='rf') state.rf=!state.rf;
  else if(id==='order') state.order=state.order===0?1:state.order===1?-1:0;
  else return false;
  state.buttonTravel[id]=G.button.travelMm;
  return true;
 }
 function advance(seconds) {
  active(); number(seconds,0,120,'seconds');
  const target=state.rf?state.powerW:0;
  state.envelopeW=target+(state.envelopeW-target)*Math.exp(-seconds/G.settlingS);
  for(const id of Object.keys(state.buttonTravel)) {
   const travel=state.buttonTravel[id]*Math.exp(-seconds/G.button.returnTauS);
   state.buttonTravel[id]=travel<1e-7?0:travel;
  }
  state.t+=seconds;
 }
 function read() {
  alive();
  const key=[state.frequencyMHz,state.powerW,state.envelopeW,state.laser,state.rf,state.order].join(':');
  if(key!==cacheKey) {
   const optical=diffraction({...specimen,frequencyMHz:state.frequencyMHz,
    wavelengthNm:L.wavelengthNm,distanceMm:L.distanceMm,index:G.index,
    interactionMm:G.interactionMm,powerW:state.envelopeW,laser:state.laser});
   const scan=scanDetector(optical.orders,G.sensor);
   const peak=scan.peaks.find(p=>p.order===state.order);
   const status=!state.laser?'SHUTTER':!scan.zeroFound?'NO ZERO':!peak?'NO PEAK':'OK';
   cached=Object.freeze({frequencyMHz:quantize(state.frequencyMHz,.01),
    setPowerW:quantize(state.powerW,.01),rfPowerW:quantize(state.envelopeW,.01),
    laser:state.laser,rf:state.rf,order:state.order,status,
    xMm:status==='OK'?peak.xMm:null,
    intensityMw:status==='OK'?peak.intensityMw:null,
    wavelengthNm:L.wavelengthNm,distanceMm:L.distanceMm,
    // The identical 12-bit CCD profile is drawn on the instrument monitor.
    profile:Object.freeze(scan.adc),peaks:Object.freeze(scan.peaks.map(Object.freeze))});
   cacheKey=key;
  }
  return cached;
 }
 function answer(a) {
  active(); keys(a,['action','speed'],'answer');
  if(a.action!=='answer') throw Error('Invalid answer action');
  const speed=number(a.speed,-Number.MAX_VALUE,Number.MAX_VALUE,'speed');
  const ok=Math.abs(speed-specimen.speed)<=G.toleranceRelative*specimen.speed;
  state.result={correct:ok,submitted:{speed},checks:{speed:ok}};
  state.phase=ok?'success':'failed';
  return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
