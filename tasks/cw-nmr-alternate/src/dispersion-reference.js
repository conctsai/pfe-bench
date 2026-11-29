import {referenceTools, nearest} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {dispersionView} from './dispersion-panel.js';
import {magnetView} from './render.js';

// These are the calibrations printed on the panel, not receive-path constants.
const PHASE_PER_REV = 90, SPAN_PER_REV = 2, POINTS_PER_REV = 128;
const Q_MV = 60, INTERVALS = 512;
const wrap = x => nearest((x % 360 + 360) % 360, .1) % 360;
const bound = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// A three-point local interpolation using only the displayed (rounded)
// frequencies and voltages. Unequal kHz intervals are handled explicitly.
export function cursorVertex(rows, index, polarity) {
 const a = rows[index - 1], b = rows[index], c = rows[index + 1];
 if (!a || !c) throw Error('Extremum not bracketed by acquired cursor readings');
 const u = a.f - b.f, v = c.f - b.f;
 const sl = (a.signal - b.signal) * polarity / u, sr = (c.signal - b.signal) * polarity / v;
 const curvature = (sr - sl) / (v - u), linear = sl - curvature * u;
 return curvature < 0 ? bound(b.f - linear / (2 * curvature), a.f, c.f) : b.f;
}

export function createDispersionPolicy(state, renderer, view, readDisplay) {
 const {camera, summary, note, front, turnTo, wait} = referenceTools(state, renderer, view);
 const read = () => readDisplay();
 const photo = pose => camera.lookAt(pose.target, pose.horizontal, pose.vertical, pose.zoom);
 const frequency = value => turnTo('frequency', nearest(bound(value, 3, 26), .001), () => read().frequencyMHz, G.frequencyPitch);
 const phase = value => turnTo('phase', wrap(value), () => read().phaseDeg, PHASE_PER_REV);
 const span = value => turnTo('span', value, () => read().spanMHz, SPAN_PER_REV);
 function* input(name) {
  for (let n = 0; read().input !== name; n++) {
   if (n >= 3) throw Error('Receiver input switch missed');
   yield camera.hit('input', 'press');
  }
 }
 function* hallTarget(target) {
  yield wait(1.6);
  for (let n = 0; n < 5; n++) {
   const difference = target - read().fieldT;
   if (Math.abs(difference) < .000051) return;
   yield camera.hit('field', 'turn', difference / G.fieldPitch); yield wait(1.6);
  }
  throw Error('Hall field outside usable control travel');
 }
 function* live(mode) {
  yield* input(mode); yield wait(.16);
  const r = read();
  summary.readings.push({kind: 'live', input: r.input, f: r.rfMHz, B: r.fieldT, phase: r.phaseDeg, signal: r.signalMV});
  return r.signalMV;
 }
 function* calibrate(at, chapter, trim = false) {
  yield* frequency(at);
  let p;
  if (trim) {
   const before = read().phaseDeg;
   const b = yield* live('LOAD'), q = yield* live('CAL');
   if (Math.abs(q - b) > .6 * Q_MV) throw Error('Phase trim is not in its locally identified quadrature');
   p = before - Math.asin((q - b) / Q_MV) * 180 / Math.PI;
  } else {
   yield* phase(0);
   const b0 = yield* live('LOAD'), q0 = yield* live('CAL');
   yield* phase(90);
   const q90 = yield* live('CAL'), b90 = yield* live('LOAD');
   p = -Math.atan2(q0 - b0, q90 - b90) * 180 / Math.PI;
  }
  yield* phase(p);
  if (!trim) {
   const b = yield* live('LOAD'), q = yield* live('CAL');
   if (Math.abs(q - b) > .08) throw Error('CAL-minus-LOAD did not establish the receiver quadrature');
   summary.readings.push({kind: 'phase-check', f: read().rfMHz, phase: read().phaseDeg, load: b, cal: q});
   note(chapter, 'CAL input and measured reference phase; the live X voltage still includes the separately observed RF background');
  }
 }
 function* sweep(mode, center, width) {
  yield* frequency(center); yield* span(width); yield* input(mode);
  yield camera.hit('acquire', 'press'); yield wait(2);
  if (read().status !== 'HOLD') throw Error('A complete acquired trace was not held');
 }
 function* cursor(id, index) {
  const key = id === 'cursorA' ? 'A' : 'B', next = bound(Math.round(index), 0, INTERVALS);
  const current = read().scope[key].index;
  if (next !== current) yield camera.hit(id, 'turn', (next - current) / POINTS_PER_REV);
  if (read().scope[key].index !== next) throw Error('Native cursor encoder missed');
 }
 function* row(index, subtract = true) {
  yield* cursor('cursorA', index);
  const r = read(), p = r.scope.A;
  if (p.nmrMV === null || (subtract && p.loadMV === null)) throw Error('No acquired data at the displayed cursor');
  if (subtract) {
   const {NMR: n, LOAD: l} = r.scope;
   if (!l || n.lowMHz !== l.lowMHz || n.highMHz !== l.highMHz || n.phaseDeg !== l.phaseDeg || n.power !== l.power)
    throw Error('Sample and baseline memories have different acquisition settings');
  }
  const result = {index: p.index, f: p.frequencyMHz, B: p.hallT, nmr: p.nmrMV, load: p.loadMV,
   signal: p.nmrMV - (subtract ? p.loadMV : 0)};
  summary.readings.push({kind: 'cursor', ...result});
  return result;
 }
 function extrema(rows) {
  const min = rows.reduce((a, r, i) => r.signal < rows[a].signal ? i : a, 0);
  const max = rows.reduce((a, r, i) => r.signal > rows[a].signal ? i : a, 0);
  if (rows[max].signal - rows[min].signal < 5) throw Error('No resolved bipolar line');
  return {minus: cursorVertex(rows, min, -1), plus: cursorVertex(rows, max, 1)};
 }
 function indexFor(f) {
  const r = read().scope;
  return Math.round((f - r.lowMHz) / (r.highMHz - r.lowMHz) * INTERVALS);
 }
 function* fineExtremum(guess, sign) {
  const center = indexFor(guess), rows = [];
  for (let j = -5; j <= 5; j++) rows.push(yield* row(bound(center + j * 10, 0, INTERVALS)));
  const best = rows.reduce((a, r, i) => r.signal * sign > rows[a].signal * sign ? i : a, 0);
  if (best === 0 || best === rows.length - 1) {
   // Honest widening, using the already acquired trace and actual cursors.
   const expanded = [];
   for (let j = -9; j <= 9; j++) expanded.push(yield* row(bound(center + j * 10, 0, INTERVALS)));
   const i = expanded.reduce((a, r, k) => r.signal * sign > expanded[a].signal * sign ? k : a, 0);
   return cursorVertex(expanded, i, sign);
  }
  return cursorVertex(rows, best, sign);
 }
 function* resonance(Btarget, suffix, previous = null) {
  yield* hallTarget(Btarget);
  yield* phase(0);
  // An approximate ratio only chooses a SEARCH window at the second field.
  // The measured extrema must still be independently bracketed there.
  const guide = previous ? previous.f0 * read().fieldT / previous.B : 14.5;
  const width = previous ? 4 : 23;
  yield* sweep('LOAD', guide, width);
  yield* sweep('NMR', guide, width);
  let largest = null;
  // The ramp starts with a real RF step. Its first ADC bins retain the
  // previously charged 8 ms receiver capacitor (the filter spec is printed).
  // Use the settled interior, not that visible edge transient, to find a line.
  for (let i = 16; i < INTERVALS; i += 16) {
   const r = yield* row(i);
   if (!largest || Math.abs(r.signal) > Math.abs(largest.signal)) largest = r;
  }
  if (Math.abs(largest.signal) < 2) throw Error('No line in the exploratory trace');
  if (!previous) {
   note('unphased', 'Separately acquired unphased NMR and LOAD frequency sweeps: both curves are raw mixer voltages, without automatic background subtraction or resonance markers');
  }
  yield* calibrate(largest.f, 'cal-' + suffix);
  yield* sweep('LOAD', largest.f, 2.4);
  yield* sweep('NMR', largest.f, 2.4);
  const broad = [];
  for (let i = 0; i <= INTERVALS; i += 32) broad.push(yield* row(i));
  const e = extrema(broad), middle = nearest((e.minus + e.plus) / 2, .001);
  yield* calibrate(middle, '', true);
  yield* sweep('LOAD', middle, .8);
  if (!previous) {
   note('baseline', 'A separately acquired LOAD background; the older NMR memory retains its own reference-phase label');
  }
  yield* sweep('NMR', middle, .8);
  const minus = yield* fineExtremum(e.minus, -1), plus = yield* fineExtremum(e.plus, 1);
  yield* cursor('cursorA', indexFor(minus)); yield* cursor('cursorB', indexFor(plus));
  const B = (read().scope.A.hallT + read().scope.B.hallT) / 2;
  const measuredMidpoint = nearest((minus + plus) / 2, .001);
  const record = read().scope.NMR;
  const pair = {kind: 'resonance', B, f0: measuredMidpoint, minus, plus,
   phaseDeg: record.phaseDeg, scanCenterMHz: (record.lowMHz + record.highMHz) / 2,
   scanSpanMHz: record.highMHz - record.lowMHz};
  summary.readings.push(pair);
  note('resonance-' + suffix, 'Held NMR and LOAD sweeps: manual A/B cursors at the negative/positive lobes; the CW center dial is set to their measured midpoint',false);
  // Recorder view has remained unchanged throughout both acquisitions.
  return pair;
 }
 function* actions() {
  note('overview', 'CW magnet, unchanged specimen and Hall probe, and the phase-sensitive receiver/XY recorder in their initial state', false);
  note('magnet', 'The sample, RF coil and offset Hall probe between the pole faces; the sealed remanent attachment is unchanged');
  yield photo(magnetView());
  yield front();
  note('receiver', 'Receiver nameplate, calibrated controls and empty native display before acquisition');
  yield photo(dispersionView());
  if (!read().power) yield camera.hit('power', 'press');
  const a = yield* resonance(.33, 'a');
  const b = yield* resonance(.43, 'b', a);
  const gamma = Number(((b.f0 - a.f0) / (b.B - a.B)).toFixed(6));
  summary.counterfactual = {kind: 'one-field Hall ratio', f: a.f0, B: a.B, gamma: a.f0 / a.B};
  summary.controls = {positive: {gamma, expectedSuccess: true}, wrong: {gamma: gamma * 1.1, expectedSuccess: false},
   nearWrong: {gamma: gamma * 1.025, expectedSuccess: false}};
  note('result', 'Final held frequency traces and raw cursor values; the submitted result is a frequency-versus-Hall slope in MHz/T', true, 5.5);
  yield {action: 'answer', gamma};
 }
 const iterator = actions();
 return {next: () => {
  const action = iterator.next().value;
  if (!action) return null;
  // Sub-millipixel ray differences from floating-point bounding boxes are
  // not instrument information. Serialize reproducible public controls at
  // far finer than a pixel, without modifying any measurement/readout.
  const result = {...action};
  for (const key of ['x', 'y', 'focus_x', 'focus_y'])
   if (key in result) result[key] = Number(result[key].toFixed(6));
  for (const key of ['turns', 'horizontal', 'vertical', 'zoom', 'seconds'])
   if (key in result) result[key] = Number(result[key].toFixed(9));
  return result;
 }};
}

