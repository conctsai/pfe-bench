import {referenceTools} from '../shared/bench-metrology.js';
import {S} from './standard-geometry.js';
import {standardMeterView,standardSourceView,standardDialView,standardBoxView,
 standardBridgeView,standardCalibrationView,standardRatioView} from './standard-render.js';

// Only public controls, rounded detector readings and printed calibration values.
// No circuit inversion from private voltages, seeded specimen, targets or verifier.
export function createStandardPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const set=(id,field,value,pitch)=>turnTo(id,value,()=>readDisplay()[field],pitch);
 const rotor=value=>set('rotor','rotorDeg',Math.round(value*100)/100,S.rotorPitch);
 const box=value=>set('box','boxOhm',Math.round(value*100)/100,S.boxPitch);
 const bound=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
 const norm=m=>Math.hypot(m.xMV,m.yMV);
 function read(label) {
  const m=readDisplay();
  if(!m.power||m.xOverload||m.yOverload)throw Error('Comparison requires powered, in-range public detector data');
  summary.readings.push({...m,label,timeS:state.t});return m;
 }
 function* photo(name,caption,pose=standardMeterView()) {
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* actions() {
  note('standard-overview','Compare the unknown coil with a lossy inductance standard, a series resistance box, and unequal ratio arms.',false);
  yield* photo('standard-topology','Check the coil on A–B, the inductance standard on A–E, the resistance box on E–C, and the 1000 Ω and 100 Ω arms on B–D and C–D.',standardBridgeView());
  yield front();
  yield* photo('standard-ratio-arms','Read P = 1000.00 Ω on B–D and Q = 100.00 Ω on C–D. Keep the ratio arms in this order.',standardRatioView());
  yield front();
  yield* photo('standard-calibration','The standard has a series resistance rs = 3.600 Ω. The Ls display and the nonlinear scale are calibrated in mH.',standardCalibrationView());
  yield front();
  yield* set('frequency','frequencyHz',600,S.frequencyPitch);
  yield* rotor(90);yield* box(14);
  if(!readDisplay().power)yield camera.hit('power','press');
  yield wait(.04);
  yield* photo('standard-startup','At 0.04 s after switch-on, the inductor currents and synchronous detector are still settling. Wait before reading the balance.');
  yield front();yield wait(2);
  let base=read('initial-unbalance');
  yield* photo('standard-unbalanced','Record both imbalance components at 600 Hz. Balancing a complex impedance requires nulling X and Y together.');
  yield front();
  // Measured 2x2 sensitivity: perturb each physical control independently, then
  // use the two observed phase directions for a small manual Newton correction.
  // The hardware has no auto-null action; every movement below is a public turn.
  for(let iteration=0;iteration<7&&norm(base)>.08;iteration++) {
   const da=base.rotorDeg>176?-3:3,db=base.boxOhm>33?-1:1;
   yield* rotor(base.rotorDeg+da);yield wait(2);
   const a=read('rotor-probe-'+(iteration+1));
   if(iteration===0) {
    yield* photo('standard-rotor-response','Turn only the inductance rotor and record how X and Y change. One gear turn rotates the rotor by 18°.');yield front();
   }
   yield* rotor(base.rotorDeg);yield* box(base.boxOhm+db);yield wait(2);
   const b=read('resistance-probe-'+(iteration+1));
   if(iteration===0) {
    yield* photo('standard-resistance-response','Restore the inductance and increase only the resistance box setting. The second phase response determines the loss balance.');yield front();
   }
   const ax=(a.xMV-base.xMV)/(a.rotorDeg-base.rotorDeg),ay=(a.yMV-base.yMV)/(a.rotorDeg-base.rotorDeg);
   const bx=(b.xMV-base.xMV)/(b.boxOhm-base.boxOhm),by=(b.yMV-base.yMV)/(b.boxOhm-base.boxOhm);
   const determinant=ax*by-bx*ay;
   if(Math.abs(determinant)<.01)throw Error('Measured bridge sensitivities are not independent');
   const deltaA=(-base.xMV*by+base.yMV*bx)/determinant;
   const deltaB=(base.xMV*ay-base.yMV*ax)/determinant;
   yield* box(base.boxOhm);
   yield* rotor(bound(base.rotorDeg+bound(deltaA,-35,35),S.rotorMin,S.rotorMax));
   yield* box(bound(base.boxOhm+bound(deltaB,-15,15),S.boxMin,S.boxMax));
   yield wait(2);base=read('corrected-'+(iteration+1));
   if(iteration===0) {
    yield* photo('standard-first-correction','Use both measured responses to adjust the two controls. Let the readings settle before fine adjustment.');yield front();
   }
  }
  if(norm(base)>.08)throw Error('Comparison reference did not reach the readable complex null');
  yield* photo('standard-null-600','At 600 Hz, X and Y both approach zero when the complex impedances of the standard and unknown arms balance.');yield front();
  yield* photo('standard-dial-final','Read Ls in mH at balance and check the rotor angle against the nonlinear scale.',standardDialView());yield front();
  yield* photo('standard-box-final','Read the balanced resistance Rb in ohms and include the inductance standard’s own resistance rs.',standardBoxView());yield front();
  yield* set('frequency','frequencyHz',900,S.frequencyPitch);yield wait(2);
  const check=read('frequency-check');
  if(norm(check)>.15)throw Error('Two-frequency comparison null is inconsistent');
  yield* photo('standard-null-900','Change only the frequency to 900 Hz. The series R–L arms have a frequency-independent ratio and remain nearly balanced.');yield front();
  yield* photo('standard-frequency-final','Confirm the source frequency and the 1.000 V RMS calibration with the source on.',standardSourceView());
  const ratio=check.calibration.pOhm/check.calibration.qOhm;
  const L=ratio*check.standardLmH,R=ratio*(check.boxOhm+check.calibration.standardLossOhm);
  note('standard-result','From Zx/P = (Rb + rs + jωLs)/Q, L = (P/Q)Ls = '+L.toFixed(2)+
   ' mH; R = (P/Q)(Rb + rs) = '+R.toFixed(2)+' Ω. Submit both quantities together.',true,6);
  yield {action:'answer',L,R};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
