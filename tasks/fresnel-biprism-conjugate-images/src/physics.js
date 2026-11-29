import {G} from './geometry.js';

const TAU = 2 * Math.PI;
const A = G.apexDeg * Math.PI / 180;

export const deflectionRad = Math.asin(G.glassIndex * Math.sin(A)) - A;
const slope = Math.tan(deflectionRad);

// Eight-point Gauss-Legendre quadrature; aperture boundaries are integrated
// separately, never approximated by accepting/rejecting quadrature nodes.
const NODES = [
 .1834346424956498, .5255324099163290,
 .7966664774136267, .9602898564975363
];
const WEIGHTS = [
 .3626837833783620, .3137066458778873,
 .2223810344533745, .1012285362903763
];

function integral(lo, hi, f) {
 if (hi <= lo) return 0;
 const mid = (lo + hi) / 2, half = (hi - lo) / 2;
 let sum = 0;
 for (let i = 0; i < NODES.length; i++) {
  const offset = half * NODES[i];
  sum += WEIGHTS[i] * (f(mid - offset) + f(mid + offset));
 }
 return half * sum;
}

export function sampleY(i) {
 return G.scanMin +
  (G.scanMax - G.scanMin) * i / (G.patternSamples - 1);
}

/**
 * Horizontal optical section at z=G.axisZ.
 *
 * Thin-prism/paraxial virtual-source approximation:
 * a=s*tan(delta), virtual sources at (0,u+h*a), h=+1/-1.
 * A ray reaching (D,y) crosses the prism at
 * q=(s/D)*y+(1-s/D)*(u+h*a).
 * It is admitted only through its own half: 0 <= h*q <= halfWidth.
 * Its incident backprojection is q-s*(outgoingSlope+h*tan(delta))=u.
 *
 * Slit elements u are mutually incoherent, but each element's two branches
 * are coherent. A half-dependent phase piston -h*u*tan(delta) preserves
 * their common incident slit wavefront. Without it, extended-slit
 * coherence would have the wrong distance dependence.
 *
 * Intensities use a fixed constructive two-beam reference, not frame-wise
 * min/max normalization. One unobstructed branch is approximately 0.25.
 */
export function createField(s, D, lambdaNm, power = true) {
 if (!Number.isFinite(s) || !Number.isFinite(D) || s <= 0 || D <= s ||
     !Number.isFinite(lambdaNm) || lambdaNm <= 0 ||
     typeof power !== 'boolean') {
  throw Error('Invalid optical parameters');
 }
 if (!power) return () => 0;

 const lambda = lambdaNm * 1e-6; // nm -> mm
 const a = s * slope, r = s / D, k = 1 - r;
 const width = G.slitWidth, half = width / 2;
 const D2 = D * D;

 // Interval of physical slit coordinates transmitted through half h.
 function admitted(y, h) {
  const qLo = h > 0 ? 0 : -G.prismHalfWidth;
  const qHi = h > 0 ? G.prismHalfWidth : 0;
  return [
   Math.max(-half, (qLo - r * y) / k - h * a),
   Math.min(half, (qHi - r * y) / k - h * a)
  ];
 }

 return function intensity(y) {
  if (!Number.isFinite(y)) throw Error('Invalid receiver coordinate');
  const plus = admitted(y, 1), minus = admitted(y, -1);

  const pPlus = integral(...plus, u => {
   const b = y - u - a;
   return D2 / (D2 + b * b);
  });
  const pMinus = integral(...minus, u => {
   const b = y - u + a;
   return D2 / (D2 + b * b);
  });

  const overlapLo = Math.max(plus[0], minus[0]);
  const overlapHi = Math.min(plus[1], minus[1]);
  const cross = integral(overlapLo, overlapHi, u => {
   const b = y - u;
   const Lp = Math.hypot(D, b - a);
   const Lm = Math.hypot(D, b + a);
   // Rationalized distance subtraction avoids cancellation near the axis.
   const pathDifference = -4 * a * b / (Lp + Lm) - 2 * slope * u;
   return D2 / (Lp * Lm) * Math.cos(TAU * pathDifference / lambda);
  });

  const value = (pPlus + pMinus + 2 * cross) / (4 * width);
  return Math.max(0, Math.min(1, value));
 };
}

export function samplePattern(field) {
 return Array.from({length: G.patternSamples}, (_, i) => field(sampleY(i)));
}
