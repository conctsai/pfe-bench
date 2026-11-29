import {G} from './geometry.js';

export const rad = degrees => degrees * Math.PI / 180;
export const deg = radians => radians * 180 / Math.PI;
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const lambdaMM = G.lambdaMM;

export function randomStream(seed) {
 let a = seed >>> 0;
 return () => {
  a = (a + 0x6D2B79F5) >>> 0;
  let b = Math.imul(a ^ (a >>> 15), a | 1);
  b ^= b + Math.imul(b ^ (b >>> 7), b | 61);
  return ((b ^ (b >>> 14)) >>> 0) / 4294967296;
 };
}

// Deterministic physical fabrication parameters, never native readout fields.
export function makeSpecimen(seed, variant, hardening=false) {
 if (!['wire-grid', 'dielectric'].includes(variant))
  throw Error('Invalid specimen variant');
 const random = randomStream(seed);
 const between = (lo, hi) => lo + (hi - lo) * random();
 const wire = variant === 'wire-grid';
 return {
  variant,
  d: hardening?between(50,58):between(G.dMin, G.dMax),
  W: between(G.widthMin, G.widthMax),
  N: hardening?5:wire?5:7,
  amplitudeMV: between(G.amplitudeMinMV, G.amplitudeMaxMV),
  backgroundMV: between(0.15, 0.4),
  leakageMV: between(0.6, 1.2),
  height: G.sample.height,
  sheetThickness: wire ? 2 * G.sample.wireRadius
                        : G.sample.dielectricThickness,
  wireRadius: wire ? G.sample.wireRadius : 0,
  wirePitch: wire ? G.sample.wirePitch : 0,
  frameRadius: wire ? G.sample.frameRadius : 0
 };
}

export function sinc(x) {
 if (Math.abs(x) < 1e-4) {
  const x2 = x * x;
  return 1 - x2 / 6 + x2 * x2 / 120;
 }
 return Math.sin(x) / x;
}

export function scatteringVector(crystalDeg, receiverDeg, index = 1) {
 const theta = rad(crystalDeg), phi = rad(receiverDeg);
 const k = 2 * Math.PI * index / lambdaMM;
 const qx = k * (Math.cos(phi) - 1);
 const qy = k * Math.sin(phi);
 return {
  qn: -qx * Math.sin(theta) + qy * Math.cos(theta),
  qt: qx * Math.cos(theta) + qy * Math.sin(theta)
 };
}

// Explicit finite complex sum avoids the removable singularities of
// sin(N*x/2)/sin(x/2), including at exact Bragg maxima.
export function latticeIntensity(qn, specimen) {
 let re = 0, im = 0;
 for (let j = 0; j < specimen.N; j++) {
  const offset = specimen.planeOffsets?.[j]
   ?? (j - (specimen.N - 1) / 2) * specimen.d;
  const phase = qn * offset;
  re += Math.cos(phase);
  im += Math.sin(phase);
 }
 return clamp((re * re + im * im) / (specimen.N * specimen.N), 0, 1);
}

export function analogSignalMV(specimen, crystalDeg, receiverDeg, power, index = 1) {
 if (!power) return 0;
 const {qn, qt} = scatteringVector(crystalDeg, receiverDeg, index);
 const aperture = sinc(qt * specimen.W / 2);
 const scattered = specimen.amplitudeMV
  * latticeIntensity(qn, specimen) * aperture * aperture;
 const leakage = specimen.leakageMV
  * Math.exp(-0.5 * (receiverDeg / G.leakWidthDeg) ** 2);
 return clamp(specimen.backgroundMV + scattered + leakage, 0, 100);
}

export function detectorMV(specimen, crystalDeg, receiverDeg, power) {
 const value = analogSignalMV(specimen, crystalDeg, receiverDeg, power);
 return Math.round(value * 10) / 10;
}

// OUT gives a collimated direct-beam angular reference. The replacement flat
// metal MIRROR has the same mounting tangent as the periodic specimen. Its
// specular direction calibrates the independently offset crystal encoder.
export function hardeningSignal(specimen, crystalDial, receiverDial, power, mode){
 if(!power)return 0;
 const theta=crystalDial-specimen.crystalZero,phi=receiverDial-specimen.receiverZero;
 let signal;
 if(mode==='OUT')signal=specimen.backgroundMV+85*Math.exp(-.5*(phi/1.4)**2);
 else if(mode==='MIRROR'){const {qt}=scatteringVector(theta,phi);signal=specimen.backgroundMV+80*sinc(qt*specimen.W/2)**2;}
 else signal=analogSignalMV(specimen,theta,phi,true);
 return Math.round(clamp(signal,0,100)*10)/10;
}

export function encoderAngle(shaft, zero, specification) {
 const x = shaft - zero;
 return specification.gain * x + specification.quadratic * x * x;
}

export function inverseEncoder(angle, specification) {
 const {gain, quadratic} = specification;
 return 2 * angle / (gain + Math.sqrt(gain * gain + 4 * quadratic * angle));
}

// The hub follows the drive shaft only after clearance in the gear is taken up.
export function playOperator(previous, dial, halfWidth) {
 return clamp(previous, dial - halfWidth, dial + halfWidth);
}

export function referenceFieldMV(specimen, theta, phi, mode, index = 1) {
 if (mode === 'DARK') return 0;
 if (mode === 'CAL') return G.detector.calibrationMV;
 if (mode === 'OUT')
  return specimen.backgroundMV + 85 * Math.exp(-0.5 * (phi / 1.4) ** 2);
 if (mode === 'MIRROR') {
  const {qt} = scatteringVector(theta, phi, index);
  return specimen.backgroundMV + 80 * sinc(qt * specimen.W / 2) ** 2;
 }
 return analogSignalMV(specimen, theta, phi, true, index);
}

// The immersed antennas and lattice share one homogeneous propagation medium.
// A separate, air-filled bridge has interchangeable cells filled from the bath.
export function bridgePowerMV(specimen, theta, phi, polarization, pathMM, cellMM, mode) {
 const k0 = 2 * Math.PI / lambdaMM;
 if (mode === 'DARK') return 0;
 if (mode === 'CAL6') return 6;
 if (mode === 'CAL24') return 24;
 if (mode === 'AIR' || mode === 'CELL') {
  const cell = mode === 'AIR' ? 0 : cellMM;
  const phase = k0 * ((specimen.fluidIndex - 1) * cell
   + specimen.bridgeZeroMM - 2 * pathMM);
  return G.bridge.probeMV + G.bridge.loMV
   + 2 * Math.sqrt(G.bridge.probeMV * G.bridge.loMV) * Math.cos(phase);
 }
 const index = specimen.fluidIndex;
 const {qn, qt} = scatteringVector(theta, phi, index);
 let re = 0, im = 0, background = specimen.backgroundMV;
 if (mode === 'OUT') {
  re = Math.sqrt(85 * Math.exp(-0.5 * (phi / 1.4) ** 2) * polarization);
 } else if (mode === 'MIRROR') {
  re = Math.sqrt(80 * polarization) * sinc(qt * specimen.W / 2);
 } else {
  const a = Math.sqrt(specimen.amplitudeMV * polarization)
   * sinc(qt * specimen.W / 2) / specimen.N;
  for (const y of specimen.planeOffsets) {
   re += a * Math.cos(qn * y);
   im += a * Math.sin(qn * y);
  }
  background += specimen.leakageMV * Math.exp(-0.5 * (phi / G.leakWidthDeg) ** 2);
 }
 const p = G.pivot, a = G.bridge.anchor, r = rad(phi);
 const receiver = [p[0] + G.receiverRadius * Math.cos(r),
  p[1] + G.receiverRadius * Math.sin(r), p[2]];
 const sourceToAnchor = Math.hypot(a[0] - G.source.mouth[0],
  a[1] - G.source.mouth[1], a[2] - G.source.mouth[2]);
 const anchorToReceiver = Math.hypot(...receiver.map((v, i) => v - a[i]));
 const directLength = p[0] - G.source.mouth[0] + G.receiverRadius;
 const phase = k0 * (index * (sourceToAnchor + anchorToReceiver - directLength)
  + specimen.bridgeZeroMM - 2 * pathMM);
 const lo = Math.sqrt(G.bridge.loMV);
 return background + (re + lo * Math.cos(phase)) ** 2
  + (im + lo * Math.sin(phase)) ** 2;
}

export function loadedDetectorMV(rfMV, loadKOhm, specimen) {
 const load = loadKOhm / (loadKOhm + G.detector.sourceResistanceKOhm);
 return clamp(specimen.detectorOffsetMV + specimen.detectorGain * load
  * rfMV / (1 + rfMV / G.detector.saturationMV), 0, G.detector.railMV);
}

export function recoverRF(signalMV, darkMV, calibrationMV) {
 const cal = G.detector.calibrationMV, sat = G.detector.saturationMV;
 const gain = (calibrationMV - darkMV) * (1 + cal / sat) / cal;
 const v = signalMV - darkMV;
 return v / (gain - v / sat);
}
