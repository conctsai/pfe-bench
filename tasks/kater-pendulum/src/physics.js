import {G, flexureRatio} from './geometry.js';

export const rad = degrees => degrees * Math.PI / 180;
export const deg = radians => radians * 180 / Math.PI;
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const quantize = (v, q) => Number((Math.round(v / q) * q).toFixed(6));

export function massProperties(massMM, pivot, temperatureC = 20) {
  const f = 1 + G.expansionPerK * (temperatureC - 20);
  const slider = massMM * f / 1000;
  const fixed = G.fixedXMM * f / 1000;
  const p = (pivot === 'A' ? G.xA : G.xB) * f / 1000;
  const rod = G.rodMM * f / 1000;
  const rf = G.fixedRadiusMM * f / 1000;
  const rs = G.massRadiusMM * f / 1000;
  const M = G.rodMassKg + G.fixedMassKg + G.massKg;
  const firstMoment = G.fixedMassKg * fixed + G.massKg * slider;
  const centerM = firstMoment / M;
  const I0 = G.rodMassKg * (rod * rod + (G.rodWidthMM * f / 1000) ** 2) / 12
    + G.fixedMassKg * (fixed * fixed + rf * rf / 2)
    + G.massKg * (slider * slider + rs * rs / 2);
  return {
    M, centerM, d: Math.abs(centerM - p),
    Icm: I0 - M * centerM * centerM,
    Ip: I0 - 2 * p * firstMoment + M * p * p
  };
}

export function rk4(theta, omega, acceleration, h) {
  const a1 = omega, b1 = acceleration(theta, omega);
  const a2 = omega + h * b1 / 2;
  const b2 = acceleration(theta + h * a1 / 2, a2);
  const a3 = omega + h * b2 / 2;
  const b3 = acceleration(theta + h * a2 / 2, a3);
  const a4 = omega + h * b3;
  const b4 = acceleration(theta + h * a3, a4);
  return [
    theta + h * (a1 + 2 * a2 + 2 * a3 + a4) / 6,
    omega + h * (b1 + 2 * b2 + 2 * b3 + b4) / 6
  ];
}

export function createOscillator({
  g, massMM, pivot, amplitudeDeg = G.amplitudeDeg, supportTorque = 0,
  cubicTorque = 0, viscousTorque = 0, dragTorque = 0,
  inclinationDeg = 0, temperatureC = 20
}) {
  const {M, d, Ip} = massProperties(massMM, pivot, temperatureC);
  const gravity = M * g * d * Math.cos(rad(inclinationDeg));
  const acceleration = (theta, omega) =>
    -(gravity * Math.sin(theta) + supportTorque * theta
      + cubicTorque * theta ** 3 + viscousTorque * omega
      + dragTorque * omega * Math.abs(omega)) / Ip;
  let theta = rad(amplitudeDeg), omega = 0, step = 0;
  let elapsedS = 0, compensation = 0, next = null;

  // A release-relative integration lattice makes action partitioning immaterial.
  function advance(seconds) {
    const increment = seconds - compensation;
    const sum = elapsedS + increment;
    compensation = (sum - elapsedS) - increment;
    elapsedS = sum;
    for (;;) {
      if (!next) next = rk4(theta, omega, acceleration, G.stepS);
      if ((step + 1) * G.stepS > elapsedS + 1e-12) break;
      [theta, omega] = next;
      step++;
      next = null;
    }
    const remainder = clamp(elapsedS - step * G.stepS, 0, G.stepS);
    const sample = rk4(theta, omega, acceleration, remainder);
    return {elapsedS, angleDeg: deg(sample[0]), omegaRadS: sample[1]};
  }
  return {advance};
}

export function createCoupledOscillator({
  g, massMM, pivot, amplitudeDeg, rotorAmplitudeDeg, supportTorque,
  cubicTorque = 0, viscousTorque = 0, dragTorque = 0,
  inclinationDeg = 0, temperatureC = 20
}) {
  const {M, d, Ip} = massProperties(massMM, pivot, temperatureC);
  const f = 1 + G.expansionPerK * (temperatureC - 20);
  const J = G.rotorMassKg * (G.rotorInnerMM ** 2 + G.rotorOuterMM ** 2) * f ** 2 / 2e6;
  const gravity = M * g * d * Math.cos(rad(inclinationDeg));
  const k = supportTorque * flexureRatio(massMM);
  const derivative = ([theta, omega, phi, speed]) => {
    const delta = theta - phi, relative = omega - speed;
    // Tangential leaf displacement is r*sin(delta), not r*delta.
    const coupling = k * Math.sin(delta) * Math.cos(delta) + cubicTorque * delta ** 3
      + viscousTorque * relative;
    return [omega, -(gravity * Math.sin(theta) + coupling
      + dragTorque * omega * Math.abs(omega)) / Ip,
    speed, (coupling - G.rotorReturnNm * phi - 0.0012 * speed) / J];
  };
  const add = (a, b, h) => a.map((v, i) => v + h * b[i]);
  function integrate(q, h) {
    const a = derivative(q), b = derivative(add(q, a, h / 2));
    const c = derivative(add(q, b, h / 2)), d = derivative(add(q, c, h));
    return q.map((v, i) => v + h * (a[i] + 2 * b[i] + 2 * c[i] + d[i]) / 6);
  }
  let q = [rad(amplitudeDeg), 0, rad(rotorAmplitudeDeg), 0];
  let elapsedS = 0, compensation = 0, step = 0, next = null;
  function advance(seconds) {
    const increment = seconds - compensation, sum = elapsedS + increment;
    compensation = (sum - elapsedS) - increment; elapsedS = sum;
    for (;;) {
      if (!next) next = integrate(q, G.stepS);
      if ((step + 1) * G.stepS > elapsedS + 1e-12) break;
      q = next; next = null; step++;
    }
    const s = integrate(q, clamp(elapsedS - step * G.stepS, 0, G.stepS));
    return {elapsedS, angleDeg: deg(s[0]), omegaRadS: s[1],
      rotorAngleDeg: deg(s[2]), rotorOmegaRadS: s[3]};
  }
  return {advance};
}

export function erf(x) {
  const sign = x < 0 ? -1 : 1;
  const a = Math.abs(x), t = 1 / (1 + 0.3275911 * a);
  const p = (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t
    - 0.284496736) * t + 0.254829592) * t;
  return sign * (1 - p * Math.exp(-a * a));
}

export function opticalVoltages(angleDeg, timeS, calibration, source, rotorAngleDeg = 0, referenceDeg = 0) {
  const ripple = 0.0007 * Math.sin(2 * Math.PI * 50 * timeS);
  const thermal = 0.0003 * Math.sin(0.37 * timeS);
  const noise = 0.0008 * Math.sin(617.3 * timeS + 0.4)
    + 0.0005 * Math.sin(941.7 * timeS + 1.9);
  if (source === 'REF') {
    return [2.5 + 0.8 * Math.sin(2 * Math.PI * timeS + 0.37) + noise, 2.5 + noise / 2];
  }
  const baseline = calibration.offsetV + ripple + thermal;
  const receiver = angle => baseline + calibration.gainV
    * erf((G.gateLeverMM * Math.sin(rad(angle)) - calibration.alignmentMM)
      / (Math.SQRT2 * G.beamWidthMM));
  return [
    receiver(source === 'ZERO' ? referenceDeg : angleDeg) + noise,
    receiver(source === 'ZERO' ? referenceDeg : rotorAngleDeg) + noise / 2
  ].map(v => clamp(v, 0, 5));
}
