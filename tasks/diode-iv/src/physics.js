import {G} from './geometry.js';

export const kB = 1.380649e-23;
export const e = 1.602176634e-19;
export const Vt = kB * G.temperatureK / e;
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const inputModes = ['DIODE', 'ZERO', '+REF', '-REF'];

export function saturationFactor(T, activationEV = .62) {
 return (T / G.temperatureK) ** 3
  * Math.exp(activationEV / (kB / e) * (1 / G.temperatureK - 1 / T));
}

// An off-center transition state shifts the two field-dependent barriers.
// Equal opposing rates at zero bias retain detailed balance and passivity.
export function surfaceCurrent(v, T, device) {
 const amplitude = device.surfaceA ?? 0;
 if (!amplitude) return 0;
 const factor = (T / G.temperatureK) ** 2
  * Math.exp(device.surfaceActivationEV / (kB / e) * (1 / G.temperatureK - 1 / T));
 const field = v / (device.surfaceEta * kB * T / e);
 return amplitude * factor * Math.exp((device.surfaceSkew ?? 0) * field) * Math.sinh(field);
}

// Midgap depletion-region capture has the two-carrier (ideality-two) law.
export function recombinationCurrent(v, T, device) {
 const amplitude = device.recombinationA ?? 0;
 if (!amplitude) return 0;
 const factor = (T / G.temperatureK) ** 1.5
  * Math.exp(device.recombinationActivationEV / (kB / e) * (1 / G.temperatureK - 1 / T));
 return amplitude * factor * Math.expm1(v / (2 * kB * T / e));
}

// Finite Lambertian source and receiving die, with ray/plate intersections.
// The neutral-density blade has nonzero transmission, not a perfect dark.
export function opticalFlux(slideMM) {
 const o = G.optical, dz = o.emitterHeight - o.receiverHeight;
 const radiance = o.powerMW / (Math.PI * o.emitterSize[0] * o.emitterSize[1]);
 let flux = 0;
 for (let a = 0; a < 8; a++) for (let b = 0; b < 5; b++) {
  const sx = ((a + .5) / 8 - .5) * o.emitterSize[0];
  const sy = ((b + .5) / 5 - .5) * o.emitterSize[1];
  for (let c = 0; c < 7; c++) for (let d = 0; d < 3; d++) {
   const rx = ((c + .5) / 7 - .5) * o.receiverSize[0];
   const ry = ((d + .5) / 3 - .5) * o.receiverSize[1];
   const fraction = (o.shutterHeight - o.receiverHeight) / dz;
   const x = rx + fraction * (sx - rx), y = ry + fraction * (sy - ry);
   const blocked = Math.abs(x - slideMM) <= o.shutterSize[0] / 2
    && Math.abs(y) <= o.shutterSize[1] / 2;
   const distance2 = dz * dz + (sx - rx) ** 2 + (sy - ry) ** 2;
   flux += radiance * dz * dz / (distance2 * distance2)
    * (blocked ? o.transmission : 1);
  }
 }
 return flux * o.emitterSize[0] * o.emitterSize[1] / 40
  * o.receiverSize[0] * o.receiverSize[1] / 21;
}

export function solveCircuit(sourceV, range, device, T = G.temperatureK, fluxMW = 0,
 polarizationV = null, connected = true) {
 const IsA = device.IsA * saturationFactor(T);
 const thermalV = device.eta * kB * T / e;
 const loopResistance = G.sourceResistorOhm + G.ranges[range].burdenOhm;
 const conductance = 1 / (device.leakageOhm ?? Infinity);
 const cubic = device.cubicLeakA ?? 0, photoA = (device.photoAperMW ?? 0) * fluxMW;
 const absorption = v => polarizationV === null ? 0
  : (v - polarizationV) / G.polarization.resistanceOhm;
 const dieCurrent = v => IsA * Math.expm1(v / thermalV)
  + conductance * v + cubic * v ** 3 - photoA
  + surfaceCurrent(v, T, device) + recombinationCurrent(v, T, device)
  + (device.photoConductancePerMW ?? 0) * fluxMW * v;
 const terminalVoltage = v => v + device.seriesOhm * dieCurrent(v);
 const branch = v => dieCurrent(v) + absorption(terminalVoltage(v));
 let lo = Math.min(-1, sourceV), hi = Math.max(1, sourceV);
 for (let i = 0; i < 64; i++) {
  const mid = (lo + hi) / 2;
  if (mid === lo || mid === hi) break;
  if (connected ? terminalVoltage(mid) + loopResistance * branch(mid) > sourceV
   : branch(mid) > 0) hi = mid;
  else lo = mid;
 }
 const junctionV = (lo + hi) / 2, dieCurrentA = dieCurrent(junctionV);
 const diodeV = junctionV + device.seriesOhm * dieCurrentA;
 return {junctionV, diodeV, dieCurrentA, currentA: connected ? branch(junctionV) : 0,
  polarizationA: absorption(diodeV)};
}

const uniform = word => {
 let x = Math.imul(word ^ (word >>> 16), 0x7feb352d);
 x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
 return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
};
function sampleNoise(state) {
 const word = ((state.noiseSeed ?? 0) ^ state.noiseTick) >>> 0;
 state.noiseV = .35 * G.voltageResolutionV
  * (uniform(word) + uniform(word ^ 0x243f6a88) - 1);
 state.noiseI = .35 * (uniform(word ^ 0x9e3779b9) + uniform(word ^ 0xb7e15162) - 1);
}

function inputValues(state, dc) {
 if (state.inputMode === 'ZERO') return {V: 0, I: 0, C: 0};
 if (state.inputMode === '+REF' || state.inputMode === '-REF') {
  const sign = state.inputMode === '+REF' ? 1 : -1;
  const level = state.referenceLevel ?? 1;
  return {V: sign * level * G.calibration.voltageV, C: sign * level * G.calibration.voltageV,
   I: sign * level * G.calibration.currentA[state.range]};
 }
 return {V: dc.diodeV, I: dc.currentA, C: state.polarizationV};
}

// Amplifier transfer precedes the physical meter response and digitization.
export function amplifier(value, channel, range, T, device) {
 const C = G.calibration, delta = T - C.referenceK;
 const cal = channel === 'V' ? device.voltageCal : device.currentCal?.[range];
 const full = channel === 'V' ? 1 : G.ranges[range].fullScaleA;
 const offset = (cal?.offset ?? 0)
  + delta * (channel === 'V' ? C.voltageDriftPerK : C.currentDriftA[range]);
 const gain = (cal?.gain ?? 1) + C.gainDriftPerK * delta;
 return offset + gain * value + (cal?.quadratic ?? 0) * value * value / full;
}

export function settle(state, seconds, device) {
 if (!seconds) return;
 const steps = Math.max(1, Math.ceil(seconds / .008)), h = seconds / steps;
 const sourceDecay = Math.exp(-h / G.sourceTauS), meterDecay = Math.exp(-h / G.meterTauS);
 const flux = opticalFlux(state.shutterMM ?? G.optical.travelMM);
 for (let i = 0; i < steps; i++) {
  const connected = state.power && state.inputMode === 'DIODE';
  const target = connected ? state.biasV : 0;
  state.sourceV = target + (state.sourceV - target) * sourceDecay;
  const dc = solveCircuit(state.sourceV, state.range, device, state.temperatureK, flux,
   state.polarizationV, connected);
  state.diodeV = dc.diodeV;
  state.currentA = dc.currentA;
  const previousPolarization = state.polarizationV;
  const absorptionTau = G.polarization.resistanceOhm * G.polarization.capacitanceF;
  state.polarizationV = dc.diodeV
   + (previousPolarization - dc.diodeV) * Math.exp(-h / absorptionTau);
  const input = inputValues(state, connected ? dc : {diodeV: 0, currentA: 0});
  const v = amplifier(input.V, 'V', state.range, state.electronicsK, device);
  const c = amplifier(input.C, 'V', state.range, state.electronicsK, device);
  const a = amplifier(input.I, 'I', state.range, state.electronicsK, device);
  state.voltageSignal = v + (state.voltageSignal - v) * meterDecay;
  state.capacitorSignal = c + (state.capacitorSignal - c) * meterDecay;
  state.currentSignal = a + (state.currentSignal - a) * meterDecay;
  const storedPower = G.polarization.capacitanceF
   * (state.polarizationV ** 2 - previousPolarization ** 2) / (2 * h);
  const powerW = Math.max(0, dc.currentA * dc.diodeV - storedPower + flux * .00015)
   + (state.heaterW ?? 0);
  const thermalR = device.thermalOhm ?? 0, tau = device.thermalTauS ?? 16;
  // Two-node heat flow conserves energy: half of the resistance per link.
  const Tj = state.temperatureK, Tc = state.caseK;
  const junctionTarget = Tc + thermalR * .5 * powerW;
  state.temperatureK = junctionTarget + (Tj - junctionTarget) * Math.exp(-h / (tau * .22));
  const caseTarget = G.temperatureK + (Tj - G.temperatureK) / 2;
  state.caseK = caseTarget + (Tc - caseTarget) * Math.exp(-h / (tau * .5));
  const electronicsTarget = G.temperatureK + (state.power ? 4 : 0)
   + Math.abs(state.sourceV) * 2;
  state.electronicsK = electronicsTarget + (state.electronicsK - electronicsTarget) * Math.exp(-h / 24);
  const tick = Math.floor((state.t + (i + 1) * h) * 50 + 1e-8);
  if (tick !== state.noiseTick) { state.noiseTick = tick; sampleNoise(state); }
 }
}

const rounded = (value, digits) => {
 const x = Number(value.toFixed(digits));
 return Object.is(x, -0) ? 0 : x;
};
export const rtdResistance = T => G.calibration.rtdR0
 * (1 + G.calibration.rtdAlpha * (T - 273.15));

// Amplifier noise is sample-held at 50 Hz, independent of renders and target draws.
export function meterReading(state) {
 const r = G.ranges[state.range], t = state.t;
 const pickupV = .000025 * Math.sin(17 * t) + .000012 * Math.sin(41 * t + .7);
 const pickupA = r.resolutionA * (.24 * Math.sin(23 * t + .8) + .10 * Math.sin(57 * t));
 const v = state.voltageSignal + pickupV + (state.noiseV ?? 0);
 const a = state.currentSignal + pickupA + r.resolutionA * (state.noiseI ?? 0);
 const overload = state.power && Math.abs(a) > r.fullScaleA;
 const diodeV = state.power ? rounded(v, 4) : null;
 const current = state.power && !overload ? rounded(a * r.scale, r.digits) : null;
 return {
  power: state.power, range: state.range, inputMode: state.inputMode,
  diodeV, current, currentA: current === null ? null : current / r.scale,
  currentUnit: r.unit, overload,
  junctionOhm: rounded(rtdResistance(state.temperatureK), 3),
  caseOhm: rounded(rtdResistance(state.caseK), 3),
  electronicsOhm: rounded(rtdResistance(state.electronicsK), 3),
  fluxMW: rounded(opticalFlux(state.shutterMM), 4),
  voltageText: diodeV === null ? '' : diodeV.toFixed(4),
  currentText: !state.power ? '' : overload ? 'OL' : current.toFixed(r.digits),
  capacitorV: state.power ? rounded(state.capacitorSignal + pickupV + (state.noiseV ?? 0), 4) : null
 };
}
