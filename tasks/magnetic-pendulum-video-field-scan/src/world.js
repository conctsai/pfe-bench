import {common,keys,number} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp,quantize,damping,additionalDecay,motion,positivePeak,displayPeak,fieldAfter,generateSpecimen} from './physics.js';

export function createWorld(config) {
 const seed=common(config,'magnetic-pendulum');
 const instrument=keys(config.instrument??{},['variant'],'instrument');
 const variant=instrument.variant??(seed%2?'bench':'module');
 if (!['bench','module'].includes(variant)) throw Error('Invalid instrument.variant');
 const initial=keys(config.initial??{},['fieldMT','magnet','plate','launchDeg'],'initial');
 const device=generateSpecimen(seed); // Effective conductor parameters remain closure-private.
 const fieldSetMT=quantize(initial.fieldMT===undefined?device.prescribedFieldMT:
  number(initial.fieldMT,G.fieldMinMT,G.fieldMaxMT,'initial.fieldMT'),G.fieldQuantumMT);
 const launchDeg=quantize(initial.launchDeg===undefined?10:
  number(initial.launchDeg,G.launchMinDeg,G.launchMaxDeg,'initial.launchDeg'),G.angleQuantumDeg);
 const magnet=initial.magnet===undefined?false:initial.magnet;
 if (typeof magnet!=='boolean') throw Error('Invalid initial.magnet');
 const plate=initial.plate===undefined?(variant==='bench'?'solid':'slotted'):initial.plate;
 if (!['solid','slotted'].includes(plate)) throw Error('Invalid initial.plate');
 const state={
  phase:'active',action_index:0,clicks:[],result:null,variant,t:0,
  prescribedFieldMT:device.prescribedFieldMT,fieldSetMT,fieldMT:magnet?fieldSetMT:0,
  magnet,plate,launchDeg,thetaDeg:launchDeg,velocityDegS:0,
  running:false,elapsed:0,logger:'ARMED',peaks:[],runFieldMT:null,
  notice:'CLAMPED / READY',winding:{field:fieldSetMT/G.fieldPitchMT,launch:launchDeg/G.launchPitchDeg}
 };
 let run=null, destroyed=false;
 function alive() { if (destroyed) throw Error('World destroyed'); }
 function active() { alive(); if(state.phase!=='active') throw Error('Session ended'); }
 function readinessNotice() {
  return Math.abs(state.fieldMT-(state.magnet?state.fieldSetMT:0))>G.fieldQuantumMT/2
   ?'FIELD SETTLING':'CLAMPED / READY';
 }
 function idle() {
  if (!state.running) return true;
  state.notice='RUN INTERLOCK'; return false;
 }
 function turn(id,turns) {
  active(); number(turns,-20,20,'turns');
  if (!['field','launch'].includes(id) || !idle()) return false;
  if (id==='field') {
   state.fieldSetMT=quantize(clamp(state.fieldSetMT+turns*G.fieldPitchMT,
    G.fieldMinMT,G.fieldMaxMT),G.fieldQuantumMT);
   state.winding.field=state.fieldSetMT/G.fieldPitchMT;
  } else {
   state.launchDeg=quantize(clamp(state.launchDeg+turns*G.launchPitchDeg,
    G.launchMinDeg,G.launchMaxDeg),G.angleQuantumDeg);
   state.winding.launch=state.launchDeg/G.launchPitchDeg;
   state.thetaDeg=state.launchDeg;
  }
  state.notice=readinessNotice(); return true;
 }
 function press(id) {
  active();
  if (id==='reset') {
   run=null; state.running=false; state.elapsed=0;
   state.thetaDeg=state.launchDeg; state.velocityDegS=0;
   state.peaks=[]; state.runFieldMT=null; state.logger='ARMED';
   state.notice=readinessNotice(); return true;
  }
  if (!['magnet','plate','release'].includes(id) || !idle()) return false;
  if (id==='magnet') {
   state.magnet=!state.magnet; state.notice=readinessNotice();
  } else if (id==='plate') {
   state.plate=state.plate==='solid'?'slotted':'solid';
   state.notice=readinessNotice()==='FIELD SETTLING'?'FIELD SETTLING':'CASSETTE LATCHED';
  } else {
   const target=state.magnet?state.fieldSetMT:0;
   if (Math.abs(state.fieldMT-target)>G.fieldQuantumMT/2) {
    state.notice='FIELD SETTLING'; return false;
   }
   // Regulated hold within the Hall sensor's half-count dead band.
   state.fieldMT=target;
   run={gamma:damping(device,state.plate,target).gamma,time:0,nextIndex:1,launch:state.launchDeg};
   state.running=true; state.elapsed=0; state.logger='RECORD';
   state.runFieldMT=quantize(target,G.fieldQuantumMT);
   state.peaks=[displayPeak(positivePeak(0,run.launch,run.gamma))];
   state.notice='POSITIVE PEAKS / RUN';
  }
  return true;
 }
 function advance(seconds) {
  active(); number(seconds,0,120,'seconds'); state.t+=seconds;
  if (!state.running) {
   state.fieldMT=fieldAfter(state.fieldMT,state.magnet?state.fieldSetMT:0,seconds);
   if(state.notice==='FIELD SETTLING') state.notice=readinessNotice();
   return;
  }
  run.time+=seconds; state.elapsed=run.time;
  const m=motion(run.launch,run.time,run.gamma);
  state.thetaDeg=m.thetaDeg; state.velocityDegS=m.velocityDegS;
  while (state.logger==='RECORD') {
   const peak=positivePeak(run.nextIndex,run.launch,run.gamma);
   if (peak.time>run.time+1e-10) break;
   if (peak.amplitude<G.amplitudeMinDeg-1e-10) {
    state.logger='HOLD'; state.notice='HOLD / BELOW 4 DEG'; break;
   }
   state.peaks.push(displayPeak(peak)); run.nextIndex++;
   if (state.peaks.length===G.logCapacity) {
    state.logger='HOLD'; state.notice='HOLD / MEMORY FULL';
   }
  }
 }
 function read() {
  alive();
  return {
   plate:state.plate,magnet:state.magnet,running:state.running,logger:state.logger,notice:state.notice,
   prescribedFieldMT:state.prescribedFieldMT,setpointMT:state.fieldSetMT,
   fieldMT:quantize(state.fieldMT,G.fieldQuantumMT),runFieldMT:state.runFieldMT,
   launchDeg:state.launchDeg,thetaDeg:quantize(state.thetaDeg,G.angleQuantumDeg),
   elapsed:state.elapsed<=999.999?quantize(state.elapsed,G.timeQuantumS):null,
   first:state.peaks.length?structuredClone(state.peaks[0]):null,
   last:state.peaks.length?structuredClone(state.peaks.at(-1)):null,
   peakCount:state.peaks.length,peaks:structuredClone(state.peaks)
  };
 }
 function answer(action) {
  active(); keys(action,['action','decay'],'answer');
  if (action.action!=='answer') throw Error('Invalid answer action');
  const decay=number(action.decay,-Number.MAX_VALUE,Number.MAX_VALUE,'decay');
  const expected=additionalDecay(device,device.prescribedFieldMT);
  const decayOK=Math.abs(decay-expected)<=Math.max(G.toleranceAbs,G.toleranceRel*expected);
  state.result={correct:decayOK,submitted:{decay},checks:{decay:decayOK}};
  state.phase=decayOK?'success':'failed';
  return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
