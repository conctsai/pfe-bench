import {G} from './geometry.js';

export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const quantize = (x, resolution) =>
 Math.round(x / resolution) * resolution;

// x0 in mm; time is elapsed since the start of a constant-velocity segment.
// Return-path equation: receiveTime = reflectionTime + x(reflectionTime)/c.
export function reflectionAt(receiveTime, x0, v, c) {
 const time = (c * receiveTime - x0 / 1000) / (c + v);
 return {time, x: x0 + 1000 * v * time, v};
}

export function dopplerHz(v, c, variant) {
 return variant === 'echo'
  ? G.sourceHz * (c - v) / (c + v)
  : G.sourceHz * (1 - v / c);
}

// Conservative acquisition: wait for a wave emitted at the beginning of
// steady motion to reach the receiver, or complete the echo round trip.
// Acceleration intervals and partially completed gates are never sampled.
export function acquisitionDelay(x0, v, c, variant) {
 return (variant === 'echo' ? 2 : 1) * (x0 / 1000) / (c - v);
}

// This is the exact integrated gate mean, not an instantaneous approximation:
// received phase is affine throughout an eligible constant-velocity segment.
export function coherentMean(segment, begin, end, c, variant) {
 const v = variant === 'echo'
  ? reflectionAt((begin + end) / 2, segment.x0, segment.v, c).v
  : segment.v;
 return {frequencyHz: dopplerHz(v, c, variant), sampleSpeed: v};
}

// Analytic next mechanical segment. Direction cannot change until stopped.
// Each segment ends at command speed, braking onset, or rest.
// Automatic braking follows d = v²/(2a), without clipping a moving trolley.
export function motionPlan(s) {
 const q = s.direction, a = G.acceleration;
 const u = q * s.v;
 const limit = q > 0 ? G.xMax : G.xMin;
 const d = Math.max(0, q * (limit - s.x) / 1000);
 const stopping = u * u / (2 * a);
 const margin = d - stopping;

 if (!s.running && u === 0) return {duration: Infinity, a: 0};

 // 1e-10 m is solely a floating-point boundary allowance.
 if (margin <= 1e-10) {
  return {duration: u / a, a: -q * a,
   endX: limit, endV: 0, stop: true};
 }

 const goal = s.running ? s.targetSpeed : 0;
 if (u > goal) {
  const duration = (u - goal) / a;
  return {
   duration, a: -q * a, endV: q * goal,
   endX: s.x + 1000 * q * (u + goal) * duration / 2
  };
 }

 if (u === goal) {
  if (!u) return {duration: Infinity, a: 0};
  return {
   duration: margin / u, a: 0, endV: s.v,
   endX: limit - 1000 * q * stopping
  };
 }

 const toSpeed = (goal - u) / a;
 // Stable form of (-u + sqrt(u²/2 + a*d))/a.
 const toBrake = margin / (Math.sqrt(u * u / 2 + a * d) + u);
 const brakeFirst = toBrake <= toSpeed;
 const duration = Math.min(toSpeed, toBrake);
 const finalU = brakeFirst ? Math.sqrt(u * u / 2 + a * d) : goal;
 return {
  duration, a: q * a, endV: q * finalU,
  endX: brakeFirst
   ? limit - 1000 * q * finalU * finalU / (2 * a)
   : s.x + 1000 * q * (u + finalU) * duration / 2
 };
}
