import {common, keys, number} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp, quantize, detectorMV, settle, displayMV} from './physics.js';

const TASK_ID = 'ac-inductance';
const MAX = Number.MAX_VALUE;

function randomGenerator(seed) {
 let s = seed >>> 0;
 return () => {
  s = (s + 0x6D2B79F5) >>> 0;
  let z = s;
  z = Math.imul(z ^ (z >>> 15), z | 1);
  z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
  return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
 };
}

export function createWorld(config) {
 const seed = common(config, TASK_ID);
 const instrument = keys(
  config.instrument === undefined ? {} : config.instrument,
  ['variant'], 'instrument'
 );
 const initial = keys(
  config.initial === undefined ? {} : config.initial,
  ['r4Ohm', 'capUF', 'power'], 'initial'
 );
 const variant = instrument.variant === undefined
  ? (seed % 2 ? 'digital' : 'analog')
  : instrument.variant;
 if (!['digital', 'analog'].includes(variant)) throw Error('Invalid variant');

 const random = randomGenerator(seed);

 // Target values never enter state, read(), or result.
 // Override choices do not change the sample or subsequent random draws.
 const L = 35 + 185 * random();
 const R = 90 + 230 * random();
 const defaults = {
  r4Ohm: G.r4Min + (G.r4Max - G.r4Min) * random(),
  capUF: G.capMin + (G.capMax - G.capMin) * random(),
  power: random() >= .5
 };
 const r4Initial = number(
  initial.r4Ohm === undefined ? defaults.r4Ohm : initial.r4Ohm,
  G.r4Min, G.r4Max, 'initial.r4Ohm'
 );
 const capInitial = number(
  initial.capUF === undefined ? defaults.capUF : initial.capUF,
  G.capMin, G.capMax, 'initial.capUF'
 );
 const powerInitial = initial.power === undefined ? defaults.power : initial.power;
 if (typeof powerInitial !== 'boolean') throw Error('Invalid initial.power');

 const state = {
  phase: 'active',
  action_index: 0,
  clicks: [],
  result: null,
  variant,
  t: 0,
  r4Ohm: quantize(r4Initial, G.r4Min, G.r4Max, G.r4Resolution),
  capUF: quantize(capInitial, G.capMin, G.capMax, G.capResolution),
  xMV: 0,
  yMV: 0,
  power: powerInitial,
  winding: {r4: 0, cap: 0}
 };

 // Continuous shaft positions preserve fractional-turn accumulation.
 // Electrical standards themselves use exactly the displayed quantized values.
 const shaft = {r4: state.r4Ohm, cap: state.capUF};
 const controls = {
  r4: {
   field: 'r4Ohm', lo: G.r4Min, hi: G.r4Max,
   pitch: G.r4Pitch, step: G.r4Resolution
  },
  cap: {
   field: 'capUF', lo: G.capMin, hi: G.capMax,
   pitch: G.capPitch, step: G.capResolution
  }
 };
 let destroyed = false;

 function target() {
  return detectorMV({
   L, R, r4Ohm: state.r4Ohm, capUF: state.capUF, power: state.power
  });
 }

 // A powered initial configuration is already settled at its initial settings.
 // Internal detector values remain unsaturated and unrounded.
 let detector = target();
 function publish() {
  state.xMV = displayMV(detector.xMV);
  state.yMV = displayMV(detector.yMV);
 }
 publish();

 function alive() {
  if (destroyed) throw Error('World destroyed');
 }
 function active() {
  alive();
  if (state.phase !== 'active') throw Error('Session ended');
 }

 function turn(id, turns) {
  active();
  if (id !== 'r4' && id !== 'cap') return;
  number(turns, -MAX, MAX, 'turns');
  const c = controls[id];
  const previous = shaft[id];
  // Clamp travel before multiplication, including extremely large finite turns.
  const accepted = clamp(
   turns, (c.lo - previous) / c.pitch, (c.hi - previous) / c.pitch
  );
  shaft[id] = clamp(previous + accepted * c.pitch, c.lo, c.hi);
  state[c.field] = quantize(shaft[id], c.lo, c.hi, c.step);
  state.winding[id] += (shaft[id] - previous) / c.pitch;
  // No implicit passage of time.
 }

 function press(id) {
  active();
  if (id === 'power') state.power = !state.power;
 }

 function advance(seconds) {
  active();
  number(seconds, 0, MAX - state.t, 'seconds');
  const input = target();
  detector = {
   xMV: settle(detector.xMV, input.xMV, seconds),
   yMV: settle(detector.yMV, input.yMV, seconds)
  };
  state.t += seconds;
  publish();
 }

 function read() {
  alive();
  return structuredClone(state);
 }

 function answer(action) {
  active();
  keys(action, ['action', 'L', 'R'], 'answer');
  if (action.action !== undefined && action.action !== 'answer')
   throw Error('Invalid answer action');
  const submittedL = number(action.L, -MAX, MAX, 'L (mH)');
  const submittedR = number(action.R, -MAX, MAX, 'R (ohms)');

  // Physical grading tolerances; no additional balance or workflow requirement.
  const correct =
   Math.abs(submittedL - L) <= Math.max(2, .03 * L) &&
   Math.abs(submittedR - R) <= Math.max(4, .03 * R);
  state.result = {correct, submitted: {L: submittedL, R: submittedR}};
  state.phase = correct ? 'success' : 'failed';
  return structuredClone(state.result);
 }

 function destroy() {
  destroyed = true;
 }

 // The shared bench wrapper owns action_index and clicks.
 return {state, turn, press, advance, read, answer, destroy};
}
