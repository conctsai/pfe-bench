import {G} from './geometry.js';
import {ECHO_IF} from './echo-transduction.js';
import {clamp} from './physics.js';
import {number} from '../shared/validate.js';

// Explicit phase-stroboscope hardware: low-rate, clocked quadrature records.
// No target RNG and no artificial rounding of an unsampled frequency value.
export const SAMPLER = Object.freeze({
 minHz: 120, maxHz: 240, defaultHz: 200, hzPerTurn: 10,
 clockResolutionHz: .1, adcPeakCode: 2047,
 x: 1940, y: -376, z: 83, width: 300, depth: 220, height: 106
});

export function turnSampleClock(rate, turns) {
 number(turns, -Number.MAX_VALUE, Number.MAX_VALUE, 'turns');
 return Number(clamp(rate + SAMPLER.hzPerTurn * turns,
  SAMPLER.minHz, SAMPLER.maxHz).toFixed(1));
}

// Absolute received RF phase obtained from emission/reflection/return events.
// Segment t0 is a controlled simulation timestamp, not wall-clock time.
export function echoDifferencePhase(segment, receiveTime, c) {
 const x0 = segment.x0 / 1000, v = segment.v;
 const reflection = (c * receiveTime - x0) / (c + v);
 const emitted = reflection - (x0 + v * reflection) / c;
 const t0 = segment.t0 ?? 0, lo = G.sourceHz + ECHO_IF.loTrimHz;
 return 2 * Math.PI * (G.sourceHz * (t0 + emitted) - lo * (t0 + receiveTime));
}

export function captureQuadrature(segment, begin, end, c, sampleHz) {
 number(sampleHz, SAMPLER.minHz, SAMPLER.maxHz, 'sample clock');
 const points = [], count = Math.floor((end - begin) * sampleHz + 1e-9) + 1;
 const code = x => Math.round(x * SAMPLER.adcPeakCode) / SAMPLER.adcPeakCode;
 for (let j = 0; j < count; j++) {
  const t = j / sampleHz, phase = echoDifferencePhase(segment, begin + t, c);
  points.push({ms: t * 1000, i: code(Math.cos(phase)), q: code(Math.sin(phase))});
 }
 // A circular mean of adjacent complex products is stable at a phase wrap;
 // it does not sum spurious +pi/-pi branches close to Nyquist.
 let re = 0, im = 0;
 for (let j = 1; j < points.length; j++) {
  const a = points[j - 1], b = points[j];
  re += a.i * b.i + a.q * b.q;
  im += a.i * b.q - a.q * b.i;
 }
 let principal = Math.atan2(im, re) * sampleHz / (2 * Math.PI);
 // Half-open principal interval before native digit quantization; the sign
 // exactly at Nyquist is a convention, not extra frequency information.
 if (principal >= sampleHz / 2 - 1e-9) principal = -sampleHz / 2;
 let frequencyHz = Number(principal.toFixed(1));
 if (Object.is(frequencyHz, -0)) frequencyHz = 0;
 return {sampleHz, gateMs: (end - begin) * 1000, points, frequencyHz};
}
