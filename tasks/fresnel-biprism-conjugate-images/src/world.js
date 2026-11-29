import {common, keys, number} from '../shared/validate.js';
import {G} from './geometry.js';
import {createField, samplePattern} from './physics.js';
import {meterReading} from './readout.js';

export const TASK_ID = 'fresnel-biprism';

// Deterministic apparatus realization; no random measurement noise.
function seededUnit(seed) {
 let x = (seed + 0x6D2B79F5) | 0;
 x = Math.imul(x ^ (x >>> 15), x | 1);
 x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
 return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}

export function createWorld(config) {
 const seed = common(config, TASK_ID);
 const instrument = keys(
  config.instrument === undefined ? {} : config.instrument,
  ['variant'], 'instrument'
 );
 const variant = instrument.variant === undefined
  ? (seed % 2 ? 'screen' : 'scanner') : instrument.variant;
 if (!['screen', 'scanner'].includes(variant)) throw Error('Invalid variant');

 const initial = keys(
  config.initial === undefined ? {} : config.initial,
  ['prismX', 'screenX', 'scanY', 'power'], 'initial'
 );
 function initialNumber(name, fallback, lo, hi) {
  return initial[name] === undefined
   ? fallback : number(initial[name], lo, hi, 'initial.' + name);
 }
 if (initial.power !== undefined && typeof initial.power !== 'boolean') {
  throw Error('Invalid initial.power');
 }

 // Never attached to state, readouts, result, or returned functions.
 const targetNm = 560 + 100 * seededUnit(seed);
 const state = {
  phase: 'active',
  action_index: 0,
  clicks: [],
  result: null,
  variant,
  t: 0,
  prismX: initialNumber(
   'prismX', variant === 'screen' ? 190 : 200, G.prismMin, G.prismMax
  ),
  screenX: initialNumber(
   'screenX', variant === 'screen' ? 680 : 720, G.screenMin, G.screenMax
  ),
  scanY: initialNumber('scanY', 0, G.scanMin, G.scanMax),
  power: initial.power === undefined ? true : initial.power,
  pattern: [],
  photodiode: 0,
  winding: {prism: 0, screen: 0, scan: 0}
 };

 const controls = new Map([
  ['prism', {
   key: 'prismX', pitch: G.prismPitch,
   min: G.prismMin, max: G.prismMax, origin: state.prismX
  }],
  ['screen', {
   key: 'screenX', pitch: G.screenPitch,
   min: G.screenMin, max: G.screenMax, origin: state.screenX
  }],
  ['scan', {
   key: 'scanY', pitch: G.scanPitch,
   min: G.scanMin, max: G.scanMax, origin: state.scanY
  }]
 ]);

 let field = null, destroyed = false;
 function alive() {
  if (destroyed) throw Error('World destroyed');
 }
 function active() {
  alive();
  if (state.phase !== 'active') throw Error('Session ended');
 }
 function refresh() {
  field = createField(state.prismX, state.screenX, targetNm, state.power);
  state.pattern = samplePattern(field);
  // Evaluated at the actual detector coordinate, not interpolated from
  // screen pixels or rounded to the pattern sampling grid.
  state.photodiode = field(state.scanY);
 }
 refresh();

 function turn(id, turns) {
  active();
  const control = controls.get(id);
  if (!control) return false; // Includes missed clicks.
  number(turns, -Number.MAX_VALUE, Number.MAX_VALUE, 'turns');
  const old = state[control.key];
  const next = Math.max(control.min, Math.min(
   control.max, old + turns * control.pitch
  ));
  state[control.key] = next;
  // Hard stops prevent both translation and further shaft rotation.
  state.winding[id] = (next - control.origin) / control.pitch;
  if (next !== old) {
   if (id === 'scan') state.photodiode = field(state.scanY);
   else refresh();
  }
  return next !== old;
 }

 function press(id) {
  active();
  if (id !== 'power') return false;
  state.power = !state.power;
  refresh();
  return true;
 }

 function advance(seconds) {
  active();
  number(seconds, 0, Number.MAX_VALUE - state.t, 'seconds');
  state.t += seconds;
  // Quasi-static optics: no invented settling drift or stochastic samples.
 }

 function read() {
  alive();
  return meterReading(state);
 }

 function answer(action) {
  active();
  keys(action, ['action', 'lambda'], 'answer');
  if (action.action !== undefined && action.action !== 'answer') {
   throw Error('Invalid answer action');
  }
  const submitted = number(
   action.lambda, Number.MIN_VALUE, Number.MAX_VALUE, 'lambda'
  );
  const success = Math.abs(submitted - targetNm) <=
   Math.max(12, .025 * targetNm);
  state.phase = success ? 'success' : 'failed';
  // No residual or numerical tolerance: either could disclose the target.
  state.result = {success, submitted: {lambda: submitted}};
  return structuredClone(state.result);
 }

 function destroy() {
  destroyed = true;
  field = null;
 }

 return {state, turn, press, advance, read, answer, destroy};
}
