import {H} from './hay-geometry.js';

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const z = (re = 0, im = 0) => ({re, im});
const add = (a, b) => z(a.re + b.re, a.im + b.im);
const sub = (a, b) => z(a.re - b.re, a.im - b.im);
const scale = (a, k) => z(k * a.re, k * a.im);
export function divide(a, b) {
 const d = b.re * b.re + b.im * b.im;
 if (!(d > 0)) throw Error('Invalid complex denominator');
 return z((a.re * b.re + a.im * b.im) / d,
  (a.im * b.re - a.re * b.im) / d);
}

// RMS phasors, exp(+j omega t). Oscillator drives A relative to D.
// Unknown series R-L is A--B, R2 is B--D, R3 is A--C.
// SERIES standard is C--Rs--E--Cs--D, NOT a Maxwell-Wien parallel arm.
// The high-impedance differential detector measures B minus C.
export function hayPhasors({L, R, rsOhm, capUF, frequencyHz, power = true, tanDelta = 0, capScale = 1}) {
 const omega = 2 * Math.PI * frequencyHz;
 const source = z(power ? H.sourceRmsV : 0);
 const zx = z(R, omega * L * 1e-3);
 const zr2 = z(H.r2Ohm), zr3 = z(H.r3Ohm);
 const actualC = capUF * capScale * 1e-6;
 const zr = z(rsOhm), zc = z(tanDelta / (omega * actualC), -1 / (omega * actualC));
 const zs = add(zr, zc);
 const leftCurrent = divide(source, add(zx, zr2));
 const rightCurrent = divide(source, add(zr3, zs));
 const b = scale(leftCurrent, H.r2Ohm);
 const c = sub(source, scale(rightCurrent, H.r3Ohm));
 const e = sub(c, scale(rightCurrent, rsOhm));
 return {zx, zr2, zr3, zr, zc, zs, a: source, b, c, d: z(), e,
  leftCurrent, rightCurrent, difference: sub(b, c)};
}

export function detectorMV(settings) {
 const d = hayPhasors(settings).difference;
 return {xMV: d.re * 1000, yMV: d.im * 1000};
}

// Exact lossy balance Zx * (Rs - j/(omega C)) = R2 R3.
// This public calculation takes CALIBRATED STANDARDS, not specimen data.
export function fromBalance({rsOhm, capUF, frequencyHz}) {
 const C = capUF * 1e-6, omega = 2 * Math.PI * frequencyHz;
 const P = H.r2Ohm * H.r3Ohm, loss = omega * rsOhm * C;
 const L = P * C / (1 + loss * loss); // henries
 return {L: L * 1e3, R: omega * omega * C * rsOhm * L};
}

export function quantize(v, lo, hi, step) {
 return clamp(Number((lo + Math.round((clamp(v, lo, hi) - lo) / step) * step)
  .toFixed(9)), lo, hi);
}

// Electrical transients at audio frequency are averaged by a synchronous detector.
// Only wait advances this exact single-pole envelope; no hidden frame-rate clock.
export function settle(previous, target, seconds) {
 return previous + (target - previous) * -Math.expm1(-seconds / H.detectorTauS);
}

export function meterReading(v) {
 return Number((Math.round(clamp(v, -H.meterLimitMV, H.meterLimitMV) /
  H.meterResolutionMV) * H.meterResolutionMV).toFixed(2)) || 0;
}

// Diode RMS converter responds to total AC energy, including its dark noise.
// Neither the voltage sign nor its phase is available through this instrument.
export function scalarDetector(settings, floorMV = .19) {
 const d=hayPhasors(settings).difference;
 return Math.sqrt((1000*d.re)**2+(1000*d.im)**2+floorMV**2);
}
export function correctedBalance(m) {
 const C=m.capUF*m.capScale*1e-6,w=2*Math.PI*m.frequencyHz;
 return fromBalance({capUF:C*1e6,rsOhm:m.rsOhm+m.tanDelta/(w*C),frequencyHz:m.frequencyHz});
}
