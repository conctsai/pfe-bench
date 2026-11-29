import {G} from './geometry.js';
import {spinField} from './local-field.js';
import {createBlochPath, bridgeVoltage} from './dispersion-signal.js';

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
export function blochMV(sample, variant, fieldT, frequencyMHz, power, transverse = 1) {
 if (!power) return 0;
 const {gamma, T2, K, offsetMV} = sample;
 const delta = 2 * Math.PI * 1e6 * T2 *
  (frequencyMHz - gamma * fieldT);
 const omega1 = 2 * Math.PI * 1e6 * gamma * G.driveUT * 1e-6 * transverse;
 const denominator = 1 + delta * delta + omega1 * omega1 * G.T1 * T2;
 const absorptive = K * omega1 * T2 / denominator * transverse;
 return offsetMV +
  (variant === 'dispersion' ? absorptive * delta : absorptive);
}

export function createModel(seed, variant, attachment = null) {
 const random = randomFor(seed);
 // Independent sample/gain/offset draws. No target values leave this closure.
 const sample = Object.freeze({
  gamma: 18 + 30 * random(),
  T2: (.9 + .6 * random()) * 1e-6,
  K: 16000 * (.94 + .12 * random()),
  offsetMV: .28 * (random() - .5)
 });

 return Object.freeze({
  // The new receiver consumes only this physical response closure. No target
  // or seeded parameter is exported to the world, renderer or reference.
  createReceivePath: initial => createBlochPath(sample, attachment, initial),
  mixer: (q, f, phase, input, power) => bridgeVoltage(q, f, phase, input, power, sample.offsetMV),
  signal: (uniformT, frequencyMHz, power) => attachment?.cells
   ? attachment.cells.reduce((sum, cell) => {
    const f = spinField(uniformT, cell.vector);
    return sum + cell.weight * blochMV(sample, variant, f.B, frequencyMHz, power, f.transverse);
   }, 0)
   : blochMV(sample, variant, uniformT, frequencyMHz, power),
  accepts: gamma =>
   Math.abs(gamma - sample.gamma) <= Math.max(.35, .014 * sample.gamma)
 });
}
