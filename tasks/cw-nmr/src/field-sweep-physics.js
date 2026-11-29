import {S, coilTurns} from './field-sweep-geometry.js';
import {spinField} from './local-field.js';

const MU0 = 4e-7 * Math.PI;
const TAU = 2 * Math.PI;
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const relax = (x, target, dt, tau) => x + (target - x) * (-Math.expm1(-dt / tau));
export const quantize = (x, digits) => Number(x.toFixed(digits));

// Biot-Savart, including the finite axial/radial winding pack. No fitted field
// scale: these are the very same circular wires drawn in the apparatus.
export function coilCoefficient(pointMM = [0, 0, 0]) {
 const [px, py, pz] = pointMM.map(x => x * 1e-3);
 let field = 0;
 for (const turn of coilTurns()) {
  const x = px - turn.x * 1e-3, r = turn.radius * 1e-3;
  if (py === 0 && pz === 0) field += MU0 * r * r / (2 * (r * r + x * x) ** 1.5);
  else {
   // At the common midplane radial components cancel between the two coils.
   const n = 128;
   for (let j = 0; j < n; j++) {
    const a = TAU * (j + .5) / n;
    const y = py - r * Math.cos(a), z = pz - r * Math.sin(a);
    field += MU0 / (4 * Math.PI) * (r * r - r * (py * Math.cos(a) + pz * Math.sin(a)))
     / (x * x + y * y + z * z) ** 1.5 * TAU / n;
   }
  }
 }
 return field;
}
const wireLengthM = coilTurns().reduce((sum, t) => sum + TAU * t.radius * 1e-3, 0);
export const COIL = Object.freeze({
 sampleTPerA: coilCoefficient(),
 hallTPerA: coilCoefficient(S.magnet.hallOffset),
 resistanceOhm: S.copperResistivity * wireLengthM / (Math.PI * (S.sweepCoil.wireRadius * 1e-3) ** 2),
 wireLengthM,
});

// Exact solution of L di/dt + R i = R I_command sin(theta). The output choke
// is part of the driver. Disabling its output leaves a passive RL decay.
export function advanceCurrent(currentA, phase, rateHz, amplitudeA, enabled, dt) {
 const tau = S.inductanceH / COIL.resistanceOhm;
 const e = Math.exp(-dt / tau), w = TAU * rateHz, lag = w * tau;
 const a = enabled ? Math.min(amplitudeA, S.voltageLimit / COIL.resistanceOhm) : 0;
 const particular = angle => a * (Math.sin(angle) - lag * Math.cos(angle)) / (1 + lag * lag);
 return currentA * e + particular(phase + w * dt) - particular(phase) * e;
}

// Rotating-frame Bloch equations after controlled adiabatic elimination of
// Mx,My (T2* ~ 1 microsecond, sweep periods >= .5 s). Longitudinal saturation
// is still integrated, not assigned its steady value at every field sample.
export function spinStep(sample, mz, fieldT, frequencyMHz, power, dt, transverse = 1) {
 const delta = TAU * 1e6 * sample.T2 * (frequencyMHz - sample.gamma * fieldT);
 const omega1 = power ? TAU * 1e6 * sample.gamma * S.driveUT * 1e-6 * transverse : 0;
 const rate = 1 / S.T1 + omega1 * omega1 * sample.T2 / (1 + delta * delta);
 const eq = 1 / (S.T1 * rate);
 const mid = eq + (mz - eq) * Math.exp(-rate * dt / 2);
 return {
  mz: eq + (mz - eq) * Math.exp(-rate * dt),
  bridgeMV: power ? sample.offsetMV + sample.K * omega1 * sample.T2 * mid * transverse / (1 + delta * delta) : 0,
 };
}

let cachedDetectorDt=-1,cachedHP=0,cachedLP=0;
function detectorFilters(dt) {
 if(dt!==cachedDetectorDt) {cachedDetectorDt=dt;cachedHP=Math.exp(-dt/S.couplingTauS);cachedLP=Math.exp(-dt/S.detectorTauS);}
}
export function createSpinDetector(sample) {
 let mz = 1, capacitorMV = 0, voltageMV = 0;
 return {
  advance(dt, fieldT, frequencyMHz, power, transverse = 1) {
   const spin = spinStep(sample, mz, fieldT, frequencyMHz, power, dt, transverse);
   mz = spin.mz;
   // Physical series coupling capacitor followed by the bridge's anti-alias
   // low-pass. Exact cascade response for a constant midpoint bridge input.
   detectorFilters(dt); const hp=cachedHP,lp=cachedLP;
   const jump = spin.bridgeMV - capacitorMV;
   voltageMV = voltageMV * lp + jump * (hp - lp) / (1 - S.detectorTauS / S.couplingTauS);
   capacitorMV = spin.bridgeMV + (capacitorMV - spin.bridgeMV) * hp;
   return voltageMV;
  },
 };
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
export function createSweepModel(seed, attachment = null) {
 const random = randomFor(seed);
 // Same specimen distribution and MHz/T acceptance as legacy cw-nmr.
 // These properties never enter state, the renderer, or the policy.
 const sample = Object.freeze({
  gamma: 18 + 30 * random(), T2: (.9 + .6 * random()) * 1e-6,
  K: 16000 * (.94 + .12 * random()), offsetMV: .28 * (random() - .5),
 });
 const detector = createSpinDetector(sample);
 // Each volume element has its own longitudinal magnetization. Filtering is
 // linear, so averaging the filtered bridge elements equals filtering their sum.
 const cells = attachment?.cells?.map(cell => ({...cell,yz2:cell.vector[1]**2+cell.vector[2]**2, detector: createSpinDetector(sample)}));
 return Object.freeze({
  advance: (dt, B, f, power) => cells ? cells.reduce((sum, cell) => {
   const bx=B+cell.vector[0],magnitude=Math.sqrt(bx*bx+cell.yz2);
   const transverse=Math.sqrt(1-(cell.vector[2]/magnitude)**2);
   return sum + cell.weight * cell.detector.advance(dt, magnitude, f, power, transverse);
  }, 0) : detector.advance(dt, B, f, power),
  accepts: gamma => Math.abs(gamma - sample.gamma) <= Math.max(.35, .014 * sample.gamma),
 });
}

// Cursors interpolate only acquired, quantized Hall/detector samples. They do
// not find peaks, change RF, acquire data, or derive any specimen property.
export function cursorReading(capture, fraction) {
 if (!capture?.samples?.length) return null;
 const rows = capture.samples, u = clamp(fraction, 0, 1) * (rows.length - 1);
 const i = Math.min(rows.length - 2, Math.floor(u)), w = u - i;
 const a = rows[Math.max(0, i)], b = rows[Math.max(0, i + 1)];
 return {
  seconds: quantize(fraction * capture.periodS, 4),
  fieldT: quantize(a.fieldT + w * (b.fieldT - a.fieldT), S.digits.fieldT),
  signalMV: quantize(a.signalMV + w * (b.signalMV - a.signalMV), S.digits.signalMV),
 };
}
