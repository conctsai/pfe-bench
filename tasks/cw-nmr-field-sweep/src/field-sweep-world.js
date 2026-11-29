import {common, keys, number} from '../shared/validate.js';
import {S, KNOBS} from './field-sweep-geometry.js';
import {ATTACHMENT, createAttachment, sweepSite} from './local-field.js';
import {COIL, clamp, relax, quantize, advanceCurrent, createSweepModel, cursorReading} from './field-sweep-physics.js';

const MAX = Number.MAX_VALUE;
function bool(v, fallback, name) {
 if (v === undefined) return fallback;
 if (typeof v !== 'boolean') throw Error('Invalid ' + name);
 return v;
}
// Exact RC solution for a linearly changing input; bounded midpoint integration
// elsewhere is much faster than explicitly resolving microsecond transverse T2.
function linearRC(previous, a, b, dt, tau) {
 const k = -Math.expm1(-dt / tau);
 return previous + (a - previous) * k + (b - a) * (1 - tau / dt * k);
}

export function createSweepWorld(config) {
 const seed = common(config, 'cw-nmr');
 const instrument = keys(config.instrument, ['design'], 'instrument');
 if (instrument.design !== 'field-sweep') throw Error('Invalid design');
 const initial = keys(config.initial === undefined ? {} : config.initial,
  ['power', 'setFieldT', 'frequencyMHz', 'sweep', 'amplitudeA', 'rateHz', 'residualFieldT'], 'initial');
 const setting = (key, fallback, min, max) => number(initial[key] === undefined ? fallback : initial[key], min, max, 'initial ' + key);
 const residual = setting('residualFieldT', 0, ATTACHMENT.minT, ATTACHMENT.maxT);
 const attachment = createAttachment(residual, sweepSite(S));
 const model = createSweepModel(seed, attachment);
 const setFieldT = setting('setFieldT', .32, S.fieldMin, S.fieldMax);
 const state = {
  phase: 'active', action_index: 0, clicks: [], result: null, design: S.design,
  t: 0, power: bool(initial.power, false, 'power'), sweep: bool(initial.sweep, false, 'sweep'),
  setFieldT, dcFieldT: setFieldT, fieldT: setFieldT + attachment.hallX,
  trimAttachment: residual !== 0,
  frequencyMHz: setting('frequencyMHz', 8, S.frequencyMin, S.frequencyMax),
  amplitudeA: setting('amplitudeA', 3.2, 0, S.amplitudeMax),
  rateHz: setting('rateHz', .5, S.rateMin, S.rateMax),
  currentA: 0, ammeterA: 0, signalMV: 0, sweepPhase: 0,
  cursorA: .05, cursorB: .55, winding: {},
  scope: {running: true, capture: null, live: null, completed: 0, settingsChanged: false},
 };
 for (const [id, k] of Object.entries(KNOBS)) state.winding[id] = (state[k.key] - k.min) / k.pitch;
 let destroyed = false, nextBin = 1;

 function alive() { if (destroyed) throw Error('World destroyed'); }
 function active() { alive(); if (state.phase !== 'active') throw Error('Session ended'); }
 function sample(fraction) {
  return {fraction, fieldT: quantize(state.fieldT, S.digits.fieldT), signalMV: quantize(state.signalMV+1.4*Math.sin(2*Math.PI*7.31*state.t+.32)+.25*Math.sin(.71*state.t), S.digits.signalMV)};
 }
 function startTrace() {
  state.scope.live = {
   samples: [sample(0)], periodS: 1 / state.rateHz,
   frequencyMHz: quantize(state.frequencyMHz, 3), setFieldT: state.setFieldT,
   amplitudeA: state.amplitudeA, power: state.power, sweep: state.sweep,
   startS: state.t, endS: null,
  };
 }
 function invalidate() {
  // Oscillator phase and current are NOT reset. An interrupted acquisition is
  // discarded; the next negative-crest trigger starts a new complete period.
  state.scope.live = null;
  state.scope.settingsChanged = true;
 }
 startTrace();

 function turn(id, turns) {
  active();
  if (!Object.hasOwn(KNOBS, id)) return;
  number(turns, -20, 20, 'turns');
  const k = KNOBS[id], old = state[k.key];
  state[k.key] = clamp(old + turns * k.pitch, k.min, k.max);
  state.winding[id] = (state[k.key] - k.min) / k.pitch;
  if (old !== state[k.key] && !id.startsWith('cursor')) invalidate();
 }
 function press(id) {
  active();
  if (id === 'power' || id === 'sweep') { state[id] = !state[id]; invalidate(); }
  else if (id === 'hold') {
   state.scope.running = !state.scope.running;
   state.scope.live = null;
   // RUN resumes on the next trigger; HOLD retains the last complete period.
  }
 }
 function binEdge() {
  const fraction = nextBin / S.samples;
  if (state.scope.running && state.scope.live) state.scope.live.samples.push(sample(fraction));
  if (nextBin === S.samples) {
   if (state.scope.running && state.scope.live?.samples.length === S.samples + 1) {
    state.scope.live.endS = state.t;
    state.scope.capture = state.scope.live;
    state.scope.completed++;
    state.scope.settingsChanged = false;
   }
   state.sweepPhase = 0;
   nextBin = 1;
   if (state.scope.running) startTrace();
   else state.scope.live = null;
  } else nextBin++;
 }
 function integrate(dt) {
  const phase = 2 * Math.PI * (state.sweepPhase - .25); // trigger at the drive's negative crest
  const oldDC = state.dcFieldT, oldI = state.currentA;
  const dcMid = relax(oldDC, state.setFieldT, dt / 2, S.fieldTauS);
  const iMid = advanceCurrent(oldI, phase, state.rateHz, state.amplitudeA, state.sweep, dt / 2);
  state.dcFieldT = relax(oldDC, state.setFieldT, dt, S.fieldTauS);
  state.currentA = advanceCurrent(oldI, phase, state.rateHz, state.amplitudeA, state.sweep, dt);
  state.signalMV = model.advance(dt, dcMid + COIL.sampleTPerA * iMid, state.frequencyMHz, state.power);
  state.fieldT = linearRC(state.fieldT, oldDC + COIL.hallTPerA * oldI + attachment.hallX,
   state.dcFieldT + COIL.hallTPerA * state.currentA + attachment.hallX, dt, S.hallTauS);
  state.ammeterA = linearRC(state.ammeterA, oldI, state.currentA, dt, S.ammeterTauS);
 }
 function advance(seconds) {
  active(); number(seconds, 0, 3600, 'seconds');
  const end = state.t + seconds;
  while (end - state.t > 1e-11) {
   const toEdge = (nextBin / S.samples - state.sweepPhase) / state.rateHz;
   const dt = Math.min(end - state.t, S.maxDtS, Math.max(0, toEdge));
   if (dt > 1e-12) {
    integrate(dt);
    state.sweepPhase += state.rateHz * dt;
    state.t += dt;
   }
   if (toEdge <= dt + 1e-11) binEdge();
  }
  state.t = end;
 }
 function read() {
  alive();
  // These are the numbers printed by the meters and cursor windows and the
  // quantized samples plotted on the scope. No private spin state is returned.
  return {
   t: state.t, design: state.design, power: state.power, sweep: state.sweep,
   setFieldT: quantize(state.setFieldT, 5), frequencyMHz: quantize(state.frequencyMHz, 3),
   amplitudeA: quantize(state.amplitudeA, 2), rateHz: quantize(state.rateHz, 3),
   fieldT: quantize(state.fieldT, 5), currentA: quantize(state.ammeterA, 3),
   signalMV: quantize(state.signalMV+1.4*Math.sin(2*Math.PI*7.31*state.t+.32)+.25*Math.sin(.71*state.t), 2), cursorA: state.cursorA, cursorB: state.cursorB,
   scope: structuredClone(state.scope),
   cursors: {
    A: cursorReading(state.scope.capture, state.cursorA),
    B: cursorReading(state.scope.capture, state.cursorB),
   },
  };
 }
 function answer(action) {
  active(); keys(action, ['action', 'gamma'], 'answer');
  if (action.action !== undefined && action.action !== 'answer') throw Error('Invalid answer action');
  const gamma = number(action.gamma, 0, MAX, 'gamma');
  const success = model.accepts(gamma);
  state.result = {success, submitted: {gamma}, unit: 'MHz/T'};
  state.phase = success ? 'success' : 'failed';
  return structuredClone(state.result);
 }
 return {state, turn, press, advance, read, answer, destroy() { destroyed = true; }};
}
