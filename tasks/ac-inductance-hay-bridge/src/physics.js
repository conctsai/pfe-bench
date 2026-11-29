import {G} from './geometry.js';

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const complex = (re = 0, im = 0) => ({re, im});
export const add = (a, b) => complex(a.re + b.re, a.im + b.im);
export const sub = (a, b) => complex(a.re - b.re, a.im - b.im);
export const mul = (a, b) =>
 complex(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
export function div(a, b) {
 const d = b.re * b.re + b.im * b.im;
 if (d === 0) throw Error('Zero complex denominator');
 return complex(
  (a.re * b.re + a.im * b.im) / d,
  (a.im * b.re - a.re * b.im) / d
 );
}

export function quantize(v, lo, hi, step) {
 const q = lo + Math.round((clamp(v, lo, hi) - lo) / step) * step;
 return clamp(Number(q.toFixed(9)), lo, hi);
}

// L is mH; R and r4Ohm are ohms; capUF is microfarads.
// RMS phasor convention: v(t) = sqrt(2) Re(V exp(j omega t)).
// Top excitation node is source; bottom node is zero.
export function bridgePhasors({L, R, r4Ohm, capUF, power = true}) {
 const omega = 2 * Math.PI * G.frequencyHz;
 const source = complex(power ? G.sourceRmsV : 0);
 const zx = complex(R, omega * L * 1e-3);
 const y4 = add(complex(1 / r4Ohm), complex(0, omega * capUF * 1e-6));
 const z4 = div(complex(1), y4);
 const left = div(mul(source, complex(G.r2)), add(zx, complex(G.r2)));
 const right = div(mul(source, z4), add(complex(G.r3), z4));
 return {zx, z4, left, right, difference: sub(left, right)};
}

export function detectorMV(parameters) {
 const d = bridgePhasors(parameters).difference;
 return {xMV: 1000 * d.re, yMV: 1000 * d.im};
}

// Exact integration for a constant input over an explicitly requested wait.
export function settle(previous, target, seconds) {
 return previous +
  (target - previous) * -Math.expm1(-seconds / G.detectorTauS);
}

// Clipping is exclusively a readout operation, not part of bridge physics.
export function displayMV(v) {
 const bounded = clamp(v, -G.meterLimitMV, G.meterLimitMV);
 const q = Math.round(bounded / G.meterResolutionMV) * G.meterResolutionMV;
 return Number(q.toFixed(1)) || 0;
}

// Renderer helper for a single, signed, calibrated expanded-null analog scale.
// Tick positions must use this same mapping; return value is in [-1, 1].
export function meterFraction(mV) {
 const v = clamp(mV, -G.meterLimitMV, G.meterLimitMV);
 return Math.asinh(v / G.analogKneeMV) /
  Math.asinh(G.meterLimitMV / G.analogKneeMV);
}
