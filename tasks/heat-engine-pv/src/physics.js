import {G} from './geometry.js';

// Fixed ideal diatomic gas. No instance-specific physical unknowns here.
export const GAMMA = 1.4;

export function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

// nR: J/K, temperature: K, volume: mL, result: kPa.
export function pressureKPa(nR, temperatureK, volumeML) {
  return 1000 * nR * temperatureK / volumeML;
}

export function adiabaticTemperature(temperatureK, fromML, toML) {
  return temperatureK * Math.pow(fromML / toML, GAMMA - 1);
}

// Exact constant-volume exponential relaxation.
// expm1 preserves accuracy for short waits; long waits reach the bath.
export function relaxTemperature(temperatureK, bathK, seconds) {
  return temperatureK +
    (bathK - temperatureK) * -Math.expm1(-seconds / G.thermalTauS);
}

export function pistonXMM(volumeML) {
  return (volumeML - G.volumeMin) * 1000 / G.pistonAreaMM2;
}

export function nativeNumber(value) {
  return Math.round(value * 10) / 10;
}

// Absolute-pressure transducer: zero, gain and quadratic membrane response.
export function sensorPressure(p, c) { return c.zero+c.gain*p+c.curve*p*p/200; }
export function calibrationAt(c, bodyK) {
  const d = bodyK - 300;
  return {
    zero: c.zero + (c.thermal ?? 0) * d,
    gain: c.gain + (c.thermalGain ?? 0) * d,
    curve: c.curve + (c.thermalCurve ?? 0) * d,
  };
}
export function invertSensor(r, c) {
 if(Math.abs(c.curve)<1e-12)return (r-c.zero)/c.gain;
 return 2*(r-c.zero)/(c.gain+Math.sqrt(c.gain*c.gain+4*c.curve*(r-c.zero)/200));
}
export function pressureCalibration(readings) {
 const [a,b,c]=readings, step=80;
 const curve=(c-2*b+a)*200/(2*step*step);
 const gain=(b-a)/step-curve*240/200;
 return {curve,gain,zero:a-gain*80-curve*80*80/200};
}
export function fitDeadVolume(v1,p1,v2,p2) { return (p2*v2-p1*v1)/(p1-p2); }
export function quasiStaticWork(nR,cold,hot,lo,hi,dead=0) {
 return nR*(hot-cold)*Math.log((hi+dead)/(lo+dead));
}

export function compartmentPressure(nR, gasK, lineK, volumeML, deadML) {
  return 1000 * nR / (volumeML / gasK + deadML / lineK);
}

// Equal-pressure open compartments exchange upstream enthalpy during motion.
// The global adiabatic pressure law conserves U=P(V+D)/(gamma-1); charge
// transfer determines the separate temperatures instead of scaling both alike.
export function adiabaticCompartments(nR, gasK, lineK, oldML, newML, deadML) {
  if (!deadML) return {gasK: adiabaticTemperature(gasK, oldML, newML), lineK};
  const p0 = compartmentPressure(nR, gasK, lineK, oldML, deadML);
  const p1 = p0 * ((oldML + deadML) / (newML + deadML)) ** GAMMA;
  const upstreamK = p1 >= p0 ? gasK : lineK;
  const oldLineCharge = .001 * p0 * deadML / lineK;
  const lineCharge = clamp(oldLineCharge + .001 * deadML * (p1 - p0) / (GAMMA * upstreamK),
    nR * 1e-9, nR * (1 - 1e-9));
  return {gasK: .001 * p1 * newML / (nR - lineCharge),
    lineK: .001 * p1 * deadML / lineCharge};
}

export function oilHeadKPa(heightMM, bodyK) {
  const density = G.oilDensity * (1 - G.oilExpansion * (bodyK - 293.15));
  return density * G.gravity * (heightMM - G.takeoffHeightMM) / 1e6;
}

// The two internal divider nodes and the meter load are solved together.
// Supply-wire voltage drop includes the current taken by the loaded bridge.
export function bridgeNetwork(p, bodyK, busV, zeroMV, calibration, leadOHM) {
  const q = sensorPressure(p, calibrationAt(calibration, bodyK)) / 1000;
  const R = G.bridgeArmOHM, M = G.meterInputOHM;
  const r1 = R * (1 + q);
  const a = 1 / r1 + 1 / R + 1 / M, b = -1 / M, d = 2 / R + 1 / M;
  const det = a * d - b * b;
  const left = (d / r1 - b / R) / det;
  const right = (a / R - b / r1) / det;
  const conductance = (1 - left) / r1 + (1 - right) / R;
  const headV = busV / (1 + 2 * leadOHM * conductance);
  return {headV, signalMV: zeroMV + 1000 * headV * (right - left)};
}

export function bridgeCoordinate(signalMV, headV, zeroMV, R = G.bridgeArmOHM, M = G.meterInputOHM) {
  const r = (signalMV - zeroMV) / (1000 * headV);
  return 1000 * 4 * (M + R) * r / (M - (2 * M + 3 * R) * r);
}

export function barrelScale(shellK) {
  return 1 + G.barrelAlpha * (shellK - G.referenceK);
}

export function chamberVolume(travelMM, shellK) {
  return (G.volumeMin + G.pistonAreaMM2 * travelMM / 1000) * barrelScale(shellK) ** 2;
}

export function platinumOHM(temperatureK) {
  const t = temperatureK - 273.15;
  return 100 * (1 + G.platinumA * t + G.platinumB * t * t);
}

export function platinumK(resistanceOHM) {
  const u = resistanceOHM / 100 - 1;
  return 273.15 + 2 * u / (G.platinumA + Math.sqrt(G.platinumA ** 2 + 4 * G.platinumB * u));
}

export function opticalAngle(yawDegrees) {
  const x0 = G.chamberXMM + G.volumeMin * 1000 / G.pistonAreaMM2 +
    G.opticalFlagOffsetMM - G.opticalHeadXMM;
  return Math.atan2(G.opticalTargetYMM - G.opticalHeadYMM, x0) +
    yawDegrees * Math.PI / 180;
}

export function opticalMM(travelMM, yawDegrees, calibration) {
  const x0 = G.chamberXMM + G.volumeMin * 1000 / G.pistonAreaMM2 +
    G.opticalFlagOffsetMM - G.opticalHeadXMM;
  const y0 = G.opticalTargetYMM - G.opticalHeadYMM;
  const a = opticalAngle(yawDegrees), dx = Math.cos(a), dy = Math.sin(a);
  const depth = x0 * dx + y0 * dy;
  const transverse = x0 * dy - y0 * dx;
  return calibration.zero + 80 * calibration.gain *
    ((transverse + travelMM * dy) / (depth + travelMM * dx) - transverse / depth);
}

// Three equally spaced physical fiducials identify the pinhole homography.
export function opticalCalibration(zero, mid, span, separation = G.referenceSpanMM) {
  const h = separation / 2, u = mid - zero, v = span - zero;
  const depth = (2 * u - v) / (2 * h * (v - u));
  return {zero, depth, gain: u * (1 + depth * h) / h};
}

export function invertOptical(reading, calibration) {
  const u = reading - calibration.zero;
  return u / (calibration.gain - calibration.depth * u);
}

export function backlashDrive(command, previous, slack) {
  return clamp(previous, command - slack / 2, command + slack / 2);
}

export function roundTo(value, quantum) {
  return Math.round(value / quantum) * quantum;
}
