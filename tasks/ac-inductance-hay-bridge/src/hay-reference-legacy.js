import {referenceTools} from '../shared/bench-metrology.js';
import {H} from './hay-geometry.js';
import {quantize, fromBalance} from './hay-physics.js';
import {hayMeterView, haySourceView, hayStandardsView, hayBridgeView} from './hay-render.js';

// Invert a MEASURED off-null voltage and the visible standard settings.
// This is ordinary phasor arithmetic; no seed, specimen or verifier access.
function inferSettings(m) {
 const omega=2*Math.PI*m.frequencyHz, xc=1/(omega*m.capUF*1e-6);
 const den=(H.r3Ohm+m.rsOhm)**2+xc*xc;
 const cRe=H.sourceRmsV*(m.rsOhm*(H.r3Ohm+m.rsOhm)+xc*xc)/den;
 const cIm=-H.sourceRmsV*H.r3Ohm*xc/den;
 const bRe=cRe+m.xMV/1000, bIm=cIm+m.yMV/1000, d=bRe*bRe+bIm*bIm;
 const R=H.r2Ohm*(H.sourceRmsV*bRe/d-1);
 const L=-H.r2Ohm*H.sourceRmsV*bIm/(d*omega); // H, inferred from detector
 if (!(R>0 && L>0)) throw Error('Hay reference requires a passive measured coil');
 const P=H.r2Ohm*H.r3Ohm, modulus=R*R+(omega*L)**2;
 return {
  rsOhm:quantize(P*R/modulus,H.rsMin,H.rsMax,H.rsResolution),
  capUF:quantize(modulus/(P*omega*omega*L)*1e6,H.capMin,H.capMax,H.capResolution)
 };
}

export function createLegacyHayPolicy(state, renderer, view, readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 function read() {
  const m=readDisplay();
  if(!m.power || m.xOverload || m.yOverload) throw Error('Hay reference requires an in-range powered display');
  summary.readings.push({...m});
  return m;
 }
 function* photo(name,caption,pose=hayMeterView()) {
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* tune(observation) {
  const next=inferSettings(observation);
  yield* turnTo('rs',next.rsOhm,()=>readDisplay().rsOhm,H.rsPitch);
  yield* turnTo('cap',next.capUF,()=>readDisplay().capUF,H.capPitch);
  yield wait(2);
 }
 function* actions() {
  note('overview','Measure a high-Q coil with a Hay bridge and a series capacitor standard.',false);
  yield* photo('circuit','Check the unknown coil between A and B, the series standard along C–E–D, and the two ratio arms.',hayBridgeView());
  yield front();
  if(!readDisplay().power)yield camera.hit('power','press');
  yield* turnTo('frequency',1000,()=>readDisplay().frequencyHz,H.frequencyPitch);
  yield* turnTo('rs',80,()=>readDisplay().rsOhm,H.rsPitch);
  yield* turnTo('cap',.1400,()=>readDisplay().capUF,H.capPitch);
  yield wait(2);
  yield* photo('oscillator','Read the AC source frequency and rated RMS voltage.',haySourceView());
  yield front();
  const before=read();
  yield* photo('unbalanced','Record the in-phase (X) and quadrature (Y) components of the B−C imbalance voltage.');
  yield front();
  yield* tune(before);
  read();
  yield* photo('first-null','At 1 kHz, adjust the series Rs and Cs until both components approach zero.');
  yield front();
  yield* turnTo('frequency',1500,()=>readDisplay().frequencyHz,H.frequencyPitch);
  yield wait(2);
  const shifted=read();
  yield* photo('frequency-shift','Change only the frequency. The original settings lose balance, as expected for a series standard.');
  yield front();
  yield* photo('frequency','Read the operating frequency again.',haySourceView());
  yield front();
  yield* tune(shifted);
  const balanced=read();
  if(Math.hypot(balanced.xMV,balanced.yMV)>.5) throw Error('Hay reference did not reach the readable null');
  yield* photo('null','Rebalance the bridge and verify that both X and Y approach zero.');
  yield front();
  yield* photo('standards','Read the series resistance Rs and capacitance Cs at balance.',hayStandardsView());
  const {L,R}=fromBalance(balanced);
  note('result','Using the measured frequency and finite-loss formula gives L = '+L.toFixed(2)+' mH, R = '+R.toFixed(2)+' Ω',true,5.5);
  yield {action:'answer',L,R};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
