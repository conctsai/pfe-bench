import {referenceTools} from '../shared/bench-metrology.js';
import {P} from './phasor-geometry.js';
import {phasorScopeView,phasorSourceView,phasorCircuitView,phasorCalibrationView} from './phasor-render.js';

// Calculation from the *displayed* RMS amplitudes, measured period/delay and the
// printed calibration card. The source's open-circuit amplitude is NOT VA.
export function fromScope(m) {
 const f=m.frequencyHz,w=2*Math.PI*f;
 const ratio=m.rmsV[0]/m.rmsV[1]*(P.gain[1]/P.gain[0])*
  Math.hypot(1,f/P.bandwidthHz[0])/Math.hypot(1,f/P.bandwidthHz[1]);
 const angle=w*m.lagUS*1e-6+Math.atan(f/P.bandwidthHz[0])-Math.atan(f/P.bandwidthHz[1])-
  w*(P.delayS[1]-P.delayS[0]);
 const rb=1/(1/P.referenceOhm+1/P.inputOhm[1]);
 return {L:rb*ratio*Math.sin(angle)/w*1e3,R:rb*(ratio*Math.cos(angle)-1)};
}

export function createPhasorPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const set=(id,field,value,pitch)=>turnTo(id,value,()=>readDisplay()[field],pitch);
 function read() {
  const visible=readDisplay(),m=visible.measurement;
  if(!visible.running||!visible.complete||!m.valid||m.rmsV.some(v=>!(v>0)))
   throw Error('Phasor reference requires a complete, unclipped sinusoidal acquisition');
  summary.readings.push(structuredClone(visible));
  return m;
 }
 function* photo(name,caption,pose=phasorScopeView()) {
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* actions() {
  note('phasor-overview','Measure amplitude and phase with a source, a series reference resistor, and a two-channel oscilloscope with a common ground.',false);
  yield* photo('phasor-ground','Check the path A–coil–B–reference resistor–G. Both channel shields connect to G.',phasorCircuitView());
  yield front();
  yield* photo('phasor-calibration','Read the channel gains, single-pole bandwidth, delay, and 1 MΩ input calibration.',phasorCalibrationView());
  yield front();
  if(!readDisplay().running)yield camera.hit('run','press');
  yield* set('frequency','frequencyHz',400,P.frequencyPitch);
  yield* set('amplitude','amplitudeV',2.4,P.amplitudePitch);
  yield* set('timebase','timebaseIndex',3,P.switchPitch);
  yield* set('ch1','ch1Index',4,P.switchPitch);
  yield* set('ch2','ch2Index',4,P.switchPitch);
  if(!readDisplay().output)yield camera.hit('output','press');
  yield wait(.00035);
  yield* photo('phasor-startup','At 0.35 ms after switch-on, coil current is still rising and acquisition is in progress.');
  yield front();
  yield wait(.08);
  const first=read();
  yield* photo('phasor-wave-400','At 400 Hz, record RMS amplitudes and CH2 lag from the two common-ground traces at 1 V/div and 500 µs/div.');
  yield front();
  yield* photo('phasor-source-400','The source is set to 2.400 V RMS open circuit. Its 50 Ω impedance changes the terminal voltage measured on CH1.',phasorSourceView());
  yield front();
  yield* set('frequency','frequencyHz',800,P.frequencyPitch);
  yield* set('timebase','timebaseIndex',2,P.switchPitch);
  yield* set('ch2','ch2Index',3,P.switchPitch);
  yield wait(.08);
  const second=read();
  yield* photo('phasor-wave-800','At 800 Hz, set 200 µs/div and 500 mV/div on CH2. Measure both amplitudes and the time lag again.');
  yield front();
  yield* photo('phasor-source-800','Confirm the second frequency and determine the real and imaginary parts of the same coil impedance separately.',phasorSourceView());
  yield front();
  yield camera.hit('run','press');
  yield* photo('phasor-hold','Stop acquisition to retain the second pair of waveforms. The circuit continues to operate.');
  const a=fromScope(first),b=fromScope(second);
  if(!(a.R>0&&a.L>0&&Math.abs(a.L-b.L)<.5&&Math.abs(a.R-b.R)<.7))
   throw Error('Independent frequency measurements are inconsistent');
  const L=(a.L+b.L)/2,R=(a.R+b.R)/2;
  note('phasor-result','Correct the channel response using Zx = (Rref∥Rin2)(VA/VB−1) and average the two measurements. L = '+L.toFixed(2)+' mH, R = '+R.toFixed(2)+' Ω',true,6);
  yield {action:'answer',L,R};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
