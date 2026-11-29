import {common, keys, number} from '../shared/validate.js';
import {G} from './geometry.js';
import {XRAY, clamp, quantize, physicalAngle, displayedAngle, countPhotons} from './physics.js';
import {createFiniteVolumeModel} from './transport.js';
import {sourceRateFromDraw} from './transport-material.js';

export function createWorld(config) {
 const seed = common(config, 'powder-xrd');
 keys(config.instrument ?? {}, ['variant'], 'instrument');
 const variant = config.instrument?.variant ?? (seed % 2 ? 'bench' : 'module');
 if (!['bench', 'module'].includes(variant)) throw Error('Invalid instrument.variant');
 const initial = config.initial ?? {};
 keys(initial, ['start', 'end', 'zero', 'dwell', 'sample', 'power', 'specimenOffsetMm'], 'initial');
 const specimenOffsetMm = initial.specimenOffsetMm === undefined ? 0 : number(initial.specimenOffsetMm, -1, 1, 'initial.specimenOffsetMm');
 const setting = (k, value, lo, hi) => quantize(initial[k] === undefined ? value : number(initial[k], lo, hi, 'initial.' + k), .01);
 const start = setting('start', 27, G.scanMin, G.scanMax);
 const end = setting('end', 58, G.scanMin, G.scanMax);
 if (end <= start) throw Error('initial.end must exceed start');
 const zero = setting('zero', 0, G.zeroMin, G.zeroMax);
 const dwell = initial.dwell ?? .25, sample = initial.sample ?? 'Si', power = initial.power ?? false;
 if (!G.dwells.includes(dwell)) throw Error('Invalid initial.dwell');
 if (!['Si', 'FCC'].includes(sample)) throw Error('Invalid initial.sample');
 if (typeof power !== 'boolean') throw Error('Invalid initial.power');
 let rng = seed >>> 0;
 const random = () => {
  rng = (rng + 0x6d2b79f5) >>> 0; let x = rng;
  x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
 };
 // Specimen and encoder error are closure-private, not answer-bearing state.
 const lattice = .390 + .050 * random();
 const zeroError = (random() < .5 ? -1 : 1) * (.18 + .25 * random());
 const sourcePhotonsPerSecond = sourceRateFromDraw(random());
 // Private deterministic profiles; no cache or material data enters read().
 const models = new Map();
 const modelFor = sample => {
  if (!models.has(sample)) models.set(sample, createFiniteVolumeModel({sample,
   latticeNm: sample === 'Si' ? XRAY.siliconA : lattice, radiusMm: G.layouts[variant].ring.radius,
   offsetMm: sample === 'Si' ? 0 : specimenOffsetMm}));
  return models.get(sample);
 };
 const state = {phase: 'active', action_index: 0, clicks: [], result: null,
  // Renderer-only mounting coordinate. A pi carousel index maps local -d to world +d.
  // No mounting coordinate is returned by read(); counting uses the private value above.
  specimenMount: Object.freeze({fccLocalX: -specimenOffsetMm}),
  variant, t: 0, start, end, zero, dwellIndex: G.dwells.indexOf(dwell), sample, power,
  warmup: 0, motorAngle: start - zero, armAngle: physicalAngle(start - zero, zeroError),
  cursorIndex: 0, running: false, progress: 0, total: 0, liveCps: null,
  message: power ? 'WARMING UP' : 'TUBE OFF', winding: {start: start / 2, end: end / 2, cursor: 0, zero: zero / .1, dwell: G.dwells.indexOf(dwell)}};
 let trace = null, scan = null, destroyed = false, cachedGraph = null;
 const alive = () => { if (destroyed) throw Error('World destroyed'); };
 const active = () => { alive(); if (state.phase !== 'active') throw Error('Session ended'); };
 const pose = () => { state.armAngle = physicalAngle(state.motorAngle, zeroError); };
 function stop(message) { scan = null; state.running = false; state.message = message; }

 function turn(id, turns) {
  active(); number(turns, -20, 20, 'turns');
  if (id === 'cursor') {
   state.cursorIndex = clamp(Math.round(state.cursorIndex + turns * G.cursorPitch), 0, Math.max(0, (trace?.points.length ?? 0) - 1));
   state.winding.cursor = state.cursorIndex / G.cursorPitch; return true;
  }
  if (state.running) return false;
  if (id === 'start' || id === 'end') {
   state[id] = quantize(clamp(state[id] + turns * G.rangePitch, G.scanMin, G.scanMax), .01);
   state.winding[id] = state[id] / G.rangePitch;
  } else if (id === 'zero') {
   state.zero = quantize(clamp(state.zero + turns * G.zeroPitch, G.zeroMin, G.zeroMax), .01);
   state.winding.zero = state.zero / G.zeroPitch;
  } else if (id === 'dwell') {
   state.dwellIndex = clamp(Math.round(state.dwellIndex + turns * G.dwellPitch), 0, G.dwells.length - 1);
   state.winding.dwell = state.dwellIndex;
  } else return false;
  return true;
 }
 function press(id) {
  active();
  if (id === 'power') {
   state.power = !state.power; state.warmup = 0;
   stop(state.power ? 'WARMING UP' : 'TUBE OFF'); state.liveCps = null;
  } else if (id === 'sample') {
   if (state.running) return false;
   state.sample = state.sample === 'Si' ? 'FCC' : 'Si';
   state.message = 'CAROUSEL: ' + state.sample;
  } else if (id === 'run') {
   if (state.running) { stop('SCAN STOPPED'); return true; }
   if (!state.power || state.warmup < 2) { state.message = 'WAIT: TUBE NOT READY'; return false; }
   if (state.end - state.start < XRAY.step) { state.message = 'ERROR: END > START'; return false; }
   const total = Math.floor((state.end - state.start + 1e-7) / XRAY.step) + 1;
   trace = {points: [], start: state.start, end: state.end, zero: state.zero, sample: state.sample,
    dwell: G.dwells[state.dwellIndex], total};
   scan = {index: 0, stage: 'move', remaining: 0, model: modelFor(state.sample)};
   state.running = true; state.progress = 0; state.total = total; state.cursorIndex = 0;
   state.winding.cursor = 0; state.message = 'SCANNING'; cachedGraph = null;
  } else return false;
  return true;
 }
 function advance(seconds) {
  active(); number(seconds, 0, 120, 'seconds'); state.t += seconds;
  if (state.power) {
   state.warmup = Math.min(2, state.warmup + seconds);
   if (['WARMING UP', 'WAIT: TUBE NOT READY'].includes(state.message) && state.warmup === 2)
    state.message = 'READY / SHIELD LOCKED';
  }
  let left = seconds;
  while (scan && left > 1e-10) {
   if (scan.stage === 'move') {
    const target = trace.start - trace.zero + scan.index * XRAY.step;
    const delta = target - state.motorAngle, dt = Math.min(left, Math.abs(delta) / G.motorSpeed);
    state.motorAngle = clamp(state.motorAngle + Math.sign(delta) * dt * G.motorSpeed, G.motorMin, G.motorMax);
    left -= dt; pose();
    if (Math.abs(state.motorAngle - target) > 1e-7) break;
    scan.stage = 'settle'; scan.remaining = G.settleTime;
   } else {
    const dt = Math.min(left, scan.remaining); left -= dt; scan.remaining -= dt;
    if (scan.remaining > 1e-10) break;
    if (scan.stage === 'settle') { scan.stage = 'count'; scan.remaining = trace.dwell; }
    else {
     // The integral uses every illuminated volume-to-aperture ray. Background
     // remains the declared smooth approximation in actual detector-arm angle.
     const rate = scan.model.rate(state.armAngle, sourcePhotonsPerSecond) + XRAY.background + .075 * state.armAngle;
     const measurement = countPhotons(rate, trace.dwell, random);
     trace.points.push({angle: displayedAngle(state.motorAngle, trace.zero), ...measurement});
     cachedGraph = null; state.liveCps = measurement.cps; state.progress = ++scan.index;
     if (scan.index === trace.total) stop('SCAN COMPLETE');
     else scan.stage = 'move';
    }
   }
  }
 }
 function graph() {
  if (!trace || !trace.points.length) return null;
  if (cachedGraph) return cachedGraph;
  const max = Math.max(1000, ...trace.points.map(p => p.cps));
  const yMax = Math.ceil(max / 1000) * 1000, heights = Array(G.graphWidth).fill(null);
  for (const p of trace.points) {
   const x = clamp(Math.round((p.angle - trace.start) / (trace.end - trace.start) * (G.graphWidth - 1)), 0, G.graphWidth - 1);
   heights[x] = Math.max(heights[x] ?? 0, Math.round(p.cps / yMax * G.graphHeight));
  }
  let previous = -1;
  for (let x = 0; x < heights.length; x++) if (heights[x] !== null) {
   if (previous >= 0) for (let j = previous + 1; j < x; j++)
    heights[j] = Math.round(heights[previous] + (heights[x] - heights[previous]) * (j - previous) / (x - previous));
   previous = x;
  }
  // These integer pixels are exactly the plotted screen profile, not raw data.
  cachedGraph = {start: trace.start, end: trace.end, yMax, heights, sample: trace.sample, zero: trace.zero};
  return cachedGraph;
 }
 function read() {
  alive();
  const point = trace?.points[state.cursorIndex];
  return {angle: displayedAngle(state.motorAngle, state.zero), start: state.start, end: state.end,
   zero: state.zero, dwell: G.dwells[state.dwellIndex], dwellIndex: state.dwellIndex,
   power: state.power, ready: state.power && state.warmup >= 2, sample: state.sample,
   running: state.running, status: state.message, progress: state.progress, total: state.total,
   liveCps: state.liveCps, cursor: point ? {index: state.cursorIndex, angle: point.angle, cps: point.cps, counts: point.counts} : null,
   graph: graph() ? structuredClone(graph()) : null};
 }
 function answer(action) {
  active(); keys(action, ['action', 'lattice'], 'answer');
  if (action.action !== 'answer') throw Error('Invalid answer action');
  const submitted = number(action.lattice, -Number.MAX_VALUE, Number.MAX_VALUE, 'lattice');
  const correct = Math.abs(submitted - lattice) <= XRAY.latticeTolerance;
  state.result = {correct, submitted: {lattice: submitted}, checks: {lattice: correct}};
  state.phase = correct ? 'success' : 'failed'; return structuredClone(state.result);
 }
 return {state, turn, press, advance, read, answer, destroy() { destroyed = true; }};
}
