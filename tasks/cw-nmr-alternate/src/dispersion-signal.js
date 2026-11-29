import {G} from './geometry.js';
import {spinField} from './local-field.js';

// Fixed receiver specifications, independent of the seeded specimen draws.
export const RX = Object.freeze({
 delayS: 42e-9, electronicsDeg: 18,
 pickupF: 1e-12, inputOhm: 50, pickupDriveV: .10, pickupGain: 96.0,
 pickupFeedS: 6e-9, // 1.2 m RF feed arm at 2.0e8 m/s, before the pickup capacitor
 calQMV: 60, filterS: .008,
 rampS: 2, intervals: 512, integrationS: 1 / 4096,
 phasePitch: 90, phaseQuantum: .1,
 spanMin: .6, spanMax: 23, spanPitch: 2,
 cursorPitch: 128,
 inputs: Object.freeze(['NMR', 'LOAD', 'CAL']),
});

// H = j*w*R*C / (1+j*w*R*C), driven through a real RF feed arm.
// This pickup is on the mixer side of the RECEIVE link, so its propagation
// phase is the feed arm's, NOT the sample/calibration receive delay.
export function pickupPhasor(frequencyMHz) {
 const omega = 2 * Math.PI * frequencyMHz * 1e6;
 const x = omega * RX.inputOhm * RX.pickupF, beta = omega * RX.pickupFeedS;
 const scale = 1000 * RX.pickupDriveV * RX.pickupGain / (1 + x * x);
 const re = scale * x * x, im = scale * x;
 return {re: re * Math.cos(beta) + im * Math.sin(beta),
  im: im * Math.cos(beta) - re * Math.sin(beta)};
}
export function bridgeVoltage(q, frequencyMHz, phaseDeg, input, power, offsetMV) {
 if (!power) return offsetMV;
 const phase = phaseDeg * Math.PI / 180;
 const theta = phase + RX.electronicsDeg * Math.PI / 180 + 2 * Math.PI * frequencyMHz * 1e6 * RX.delayS;
 const pickup = pickupPhasor(frequencyMHz);
 const baseline = offsetMV + pickup.re * Math.cos(phase) + pickup.im * Math.sin(phase);
 if (input === 'LOAD') return baseline;
 if (input === 'CAL') return baseline + RX.calQMV * Math.sin(theta);
 return baseline + q.D * Math.cos(theta) + q.A * Math.sin(theta);
}

// T2* is ~1 us, much shorter than the RF ramp's detuning time scale.
// Eliminate transverse Bloch variables adiabatically, but retain the actual
// longitudinal population, including during LOAD/CAL (receive-only switching).
// Integrate the scalar population exactly for each piecewise-midpoint drive.
export function createBlochPath(sample, attachment, initial) {
 const cells = attachment?.cells ?? [{weight: 1, vector: [0, 0, 0]}];
 function local(cell, uniform, f, power) {
  const field = spinField(uniform, cell.vector);
  const delta = 2 * Math.PI * 1e6 * sample.T2 * (f - sample.gamma * field.B);
  const omega = power ? 2 * Math.PI * sample.gamma * G.driveUT * field.transverse : 0;
  const saturation = omega * omega * G.T1 * sample.T2 / (1 + delta * delta);
  return {delta, rate: (1 + saturation) / G.T1, equilibrium: 1 / (1 + saturation),
   scale: sample.K * omega * sample.T2 * field.transverse / (1 + delta * delta)};
 }
 const population = cells.map(c => local(c, initial.uniform, initial.f, initial.power).equilibrium);
 function project(uniform, f, power, seconds = 0) {
  let A = 0, D = 0;
  cells.forEach((cell, i) => {
   const p = local(cell, uniform, f, power), before = population[i];
   let mean = before;
   if (seconds > 0) {
    const u = p.rate * seconds, change = -Math.expm1(-u);
    mean = p.equilibrium + (before - p.equilibrium) * change / u;
    population[i] = before + (p.equilibrium - before) * change;
   }
   const a = cell.weight * p.scale * mean;
   A += a; D += a * p.delta;
  });
  return {A, D};
 }
 return Object.freeze({
  instantaneous: (uniform, f, power) => project(uniform, f, power),
  step: (uniform, f, power, seconds) => project(uniform, f, power, seconds),
 });
}
