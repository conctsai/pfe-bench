import {common,keys,number} from '../shared/validate.js';
import {G} from './geometry.js';
import {O} from './otdr-geometry.js';
import {flightSeconds,deadZoneKm,detectorRatio,returnDb} from './otdr-physics.js';
import {createMetrologyWorld} from './otdr-metrology.js';

export function createOtdrWorld(config) {
 if(config.instrument?.metrology)return createMetrologyWorld(config);
 const seed=common(config,'fiber-attenuation');
 keys(config.instrument,['variant','internalEvents','bidirectionalProfile'],'instrument');
 if(config.instrument.bidirectionalProfile!==undefined&&typeof config.instrument.bidirectionalProfile!=='boolean')throw Error('Invalid instrument.bidirectionalProfile');
 if(config.instrument.internalEvents!==undefined&&typeof config.instrument.internalEvents!=='boolean')throw Error('Invalid instrument.internalEvents');
 if(config.instrument.variant!=='otdr')throw Error('Invalid instrument.variant');
 const initial=config.initial===undefined?{}:config.initial;
 keys(initial,['power','connected','running','pulseNs','cursorAkm','cursorBkm','reverse'],'initial');
 const bool=(id,fallback)=>{
  const v=initial[id]===undefined?fallback:initial[id];
  if(typeof v!=='boolean')throw Error('Invalid initial.'+id);
  return v;
 };
 const quant=(v,step)=>Number((Math.round(v/step)*step).toFixed(3));
 const setting=(id,fallback,lo,hi,step)=>quant(initial[id]===undefined?fallback
  :number(initial[id],lo,hi,'initial.'+id),step);
 let randomState=seed>>>0;
 const random=()=>{
  randomState=(randomState+0x6d2b79f5)>>>0;
  let x=randomState;x=Math.imul(x^(x>>>15),x|1);x^=x+Math.imul(x^(x>>>7),x|61);
  return ((x^(x>>>14))>>>0)/4294967296;
 };
 // Specimen parameters and unrounded optical samples never enter public state.
 const device=Object.freeze({attenuationDbKm:1.9+2*random(),
  lengthKm:2.8+.2*Math.floor(4*random()),backscatterPerKm:.0013+.0004*random(),
  events:config.instrument.internalEvents ? [
   {distanceKm:.86+.16*random(),lossDb:.8+.35*random(),reflectance:2e-5,backscatterFactor:.65},
   {distanceKm:1.88+.16*random(),lossDb:1.1+.35*random(),reflectance:4e-5,backscatterFactor:1.45}
  ] : [],modeRadiusUm:4.5,modeRadiusSlopePerKm:config.instrument.bidirectionalProfile ? .12+.06*random() : 0});
 const state={phase:'active',action_index:0,clicks:[],result:null,variant:'otdr',t:0,
  profile:config.instrument.bidirectionalProfile??false,reverse:bool('reverse',false),
  power:bool('power',false),connected:bool('connected',false),running:bool('running',false),
  pulseNs:setting('pulseNs',100,O.pulseMinNs,O.pulseMaxNs,O.pulseStepNs),
  cursorAkm:setting('cursorAkm',.10,0,O.rangeKm,O.sampleKm),
  cursorBkm:setting('cursorBkm',.35,0,O.rangeKm,O.sampleKm)};
 if(state.reverse&&!state.profile)throw Error('Reverse route requires bidirectionalProfile');
 if(state.running&&!state.power)throw Error('Running requires initial.power');
 const count=Math.round(O.rangeKm/O.sampleKm)+1;
 let destroyed=false,epochS=0,sweeps=0,trace=Array(count).fill(null),wave=null;
 const alive=()=>{if(destroyed)throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active')throw Error('Session ended');};
 function resetScan() {
  epochS=state.t;sweeps=0;trace=Array(count).fill(null);wave=null;
 }
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
  if(id==='cursorA'||id==='cursorB') {
   const key=id+'km';state[key]=quant(clamp(state[key]+turns*O.cursorPitchKm,0,O.rangeKm),O.sampleKm);
  } else if(id==='pulse') {
   const next=quant(clamp(state.pulseNs+turns*O.pulsePitchNs,O.pulseMinNs,O.pulseMaxNs),O.pulseStepNs);
   if(next!==state.pulseNs){state.pulseNs=next;resetScan();}
  } else return false;
  return true;
 }
 function press(id) {
  active();
  if(id==='power') {state.power=!state.power;if(!state.power)state.running=false;resetScan();}
  else if(id==='connect') {state.connected=!state.connected;resetScan();}
  else if(id==='end'&&state.profile){state.reverse=!state.reverse;resetScan();}
  else if(id==='run') {
   if(!state.power)return false;
   state.running=!state.running;if(state.running)resetScan();
  } else return false;
  return true;
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');state.t+=seconds;
  if(!seconds||!state.power||!state.running)return;
  if(!wave)wave=Array.from({length:count},(_,i)=>detectorRatio(flightSeconds(i*O.sampleKm),state.pulseNs,{...device,reverse:state.reverse},state.connected));
  const elapsed=state.t-epochS;
  // Pulses launch at epoch + k*T. Bin i is not observable until its round-trip
  // flight time has elapsed. Repeated noiseless pulses have the same ensemble
  // mean; sweep count is real, not a surrogate for faster optical propagation.
  for(let i=0;i<count;i++) {
   const arrivals=Math.max(0,1+Math.floor((elapsed-flightSeconds(i*O.sampleKm))/O.repetitionS+1e-10));
   if(arrivals>0)trace[i]=returnDb(wave[i]);
  }
  sweeps=Math.max(0,1+Math.floor((elapsed-flightSeconds(O.rangeKm))/O.repetitionS+1e-10));
 }
 function read() {
  alive();
  const dz=quant(Math.ceil(deadZoneKm(state.pulseNs)/O.sampleKm)*O.sampleKm,O.sampleKm);
  function cursor(km) {
   const db=trace[Math.round(km/O.sampleKm)];
   const flag=db===null?'WAIT':km<=dz?'DEAD':db>=returnDb(O.saturationRatio)?'SAT'
    :db<=returnDb(10*O.darkRatio)?'LOW':'OK';
   return {distanceKm:km,flightUs:Number((flightSeconds(km)*1e6).toFixed(2)),
    returnDb:db,flag};
  }
  const a=cursor(state.cursorAkm),b=cursor(state.cursorBkm);
  // Only screen ordinates, cursor readouts and printed calibration are mirrored.
  return {power:state.power,connected:state.connected,running:state.running,
   mode:!state.power?'POWER OFF':state.running?'ACQUIRE':trace.some(x=>x!==null)?'HOLD':'READY',
   direction:state.reverse?'END 2':'END 1',profile:state.profile,pulseNs:state.pulseNs,wavelengthNm:O.wavelengthNm,groupIndex:O.groupIndex,
   rangeKm:O.rangeKm,launchKm:O.launchKm,deadZoneKm:dz,sweeps,
   samplesDb:[...trace],cursorA:a,cursorB:b,
   deltaKm:quant(b.distanceKm-a.distanceKm,O.sampleKm),
   rawLossDb:a.flag==='OK'&&b.flag==='OK'?Number((a.returnDb-b.returnDb).toFixed(2)):null};
 }
 function answer(action) {
  active();keys(action,['action','attenuation'],'answer');
  if(action.action!=='answer')throw Error('Invalid answer action');
  const attenuation=number(action.attenuation,-Number.MAX_VALUE,Number.MAX_VALUE,'attenuation');
  const correct=Math.abs(attenuation-device.attenuationDbKm)<=G.attenuationTolerance;
  state.result={correct,submitted:{attenuation},checks:{attenuation:correct}};
  state.phase=correct?'success':'failed';return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
