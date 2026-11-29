import {G} from './geometry.js';
import {spinField} from './local-field.js';
import {quadrupoleTransitions} from './quadrupole.js';

export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

export function settleField(previous, target, seconds) {
 // Exact first-order coil response; expm1 also preserves small time steps.
 return previous + (target - previous) *
  (-Math.expm1(-seconds / G.fieldTauS));
}

function randomFor(seed) {
 let a = seed >>> 0;
 return () => {
  a = (a + 0x6D2B79F5) >>> 0;
  let b = Math.imul(a ^ (a >>> 15), a | 1);
  b ^= b + Math.imul(b ^ (b >>> 7), b | 61);
  return ((b ^ (b >>> 14)) >>> 0) / 4294967296;
 };
}

// gamma is gamma/(2π), in MHz/T. T2 is effective T2*, in seconds.
// The unusually short T2* intentionally models a strongly broadened sample.
export function blochMV(sample, variant, fieldT, frequencyMHz, power, transverse = 1, angle = null, resonanceMHz = sample.gamma * fieldT) {
 if (!power) return 0;
 const {gamma, T2, K, offsetMV} = sample;
 const delta = 2 * Math.PI * 1e6 * T2 *
  (frequencyMHz - resonanceMHz);
 const omega1 = 2 * Math.PI * 1e6 * gamma * G.driveUT * 1e-6 * transverse;
 const denominator = 1 + delta * delta + omega1 * omega1 * G.T1 * T2;
 const absorptive = K * omega1 * T2 / denominator * transverse;
 return offsetMV + (angle === null
  ? (variant === 'dispersion' ? absorptive * delta : absorptive)
  : absorptive * (Math.cos(angle) + delta * Math.sin(angle)));
}

export function createModel(seed, variant, attachment = null, reference = false, crystal = false) {
 const random = randomFor(seed);
 // Independent sample/gain/offset draws. No target values leave this closure.
 const sample = Object.freeze({
  gamma: reference ? 42.57747892 : 18 + 30 * random(),
  T2: (.9 + .6 * random()) * 1e-6,
  K: 16000 * (.94 + .12 * random()),
  offsetMV: .28 * (random() - .5)
 });
 const q=crystal?10+.4*random():0;
 const tilt=(38+4*random())*Math.PI/180,axis=[Math.cos(tilt),Math.sin(tilt),0];
 const spectra=new WeakMap();

 return Object.freeze({
  signal: (uniformT, frequencyMHz, power, rfFactor = 1, angle = null, cells = attachment?.cells) => cells
   ? cells.reduce((sum, cell) => {
    const f = spinField(uniformT, cell.vector);
    if(crystal) {
     const field=[uniformT+cell.vector[0],cell.vector[1],cell.vector[2]];
     let spectrum=spectra.get(cell);
     if(!spectrum||spectrum.uniformT!==uniformT) {
      spectrum={uniformT,lines:quadrupoleTransitions(sample.gamma,field,q,axis,cell.rfVector??[0,0,1])};
      spectra.set(cell,spectrum);
     }
     return sum+cell.weight*spectrum.lines.reduce((s,line)=>
      s+.5*blochMV({...sample,offsetMV:0},variant,f.B,frequencyMHz,power,
       line.coupling*rfFactor,angle,line.frequency),sample.offsetMV);
    }
    let transverse=f.transverse*(cell.rfFactor??1);
    if(cell.rfVector) {
     const B=[uniformT+cell.vector[0],cell.vector[1],cell.vector[2]];
     const norm2=cell.rfVector.reduce((s,v)=>s+v*v,0);
     const dot=cell.rfVector.reduce((s,v,i)=>s+v*B[i]/f.B,0);
     transverse=Math.sqrt(Math.max(0,norm2-dot*dot));
    }
    return sum + cell.weight * blochMV(sample, variant, f.B, frequencyMHz, power,
     transverse * rfFactor, angle);
   }, 0)
   : blochMV(sample, variant, uniformT, frequencyMHz, power, rfFactor, angle),
  accepts: gamma =>
   Math.abs(gamma - sample.gamma) <= Math.max(.35, .014 * sample.gamma)
 });
}

// A reversible approach reaches a different minor-loop branch. The memory is
// driven by the actual field-control displacement; wait supplies elapsed time.
export function historyTarget(command, memory, excursion, coerciveT=.012, remanentT=.02) {
 const nextMemory = memory + (Math.sign(excursion) - memory) *
  (-Math.expm1(-Math.abs(excursion) / coerciveT));
 return {memory: nextMemory, target: command + remanentT * nextMemory};
}
export const rfTransmission = (f,tune,Q=38) => 1/Math.sqrt(1+(2*Q*(f-tune)/Math.max(tune,1))**2);
