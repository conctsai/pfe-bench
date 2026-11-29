import {common, keys, number} from '../shared/validate.js';
import {H} from './hay-geometry.js';
import {clamp, quantize, detectorMV, settle, meterReading} from './hay-physics.js';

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

export function createLegacyHayWorld(config) {
 const seed = common(config, 'ac-inductance');
 const instrument = keys(config.instrument, ['variant'], 'instrument');
 if (instrument.variant !== 'hay-bridge') throw Error('Invalid Hay variant');
 const initial = keys(config.initial === undefined ? {} : config.initial,
  ['rsOhm', 'capUF', 'frequencyHz', 'power'], 'initial');
 const random = randomGenerator(seed);
 // Opaque specimen: high Q (>11 at 1 kHz). Neither value enters public state.
 // All specimens balance within the calibrated standards at every allowed frequency.
 const L = 100 + 80 * random(); // mH
 const R = 35 + 20 * random(); // ohms
 const defaults = {rsOhm: 60 + 80 * random(), capUF: .11 + .06 * random(),
  frequencyHz: 1000, power: false};
 const settings = {
  rs: {field:'rsOhm', lo:H.rsMin, hi:H.rsMax, pitch:H.rsPitch, step:H.rsResolution},
  cap: {field:'capUF', lo:H.capMin, hi:H.capMax, pitch:H.capPitch, step:H.capResolution},
  frequency: {field:'frequencyHz', lo:H.frequencyMin, hi:H.frequencyMax,
   pitch:H.frequencyPitch, step:H.frequencyResolution}
 };
 const state = {phase:'active', action_index:0, clicks:[], result:null,
  variant:'hay-bridge', t:0, power:initial.power === undefined ? defaults.power : initial.power,
  xMV:0, yMV:0, xOverload:false, yOverload:false, winding:{}};
 if (typeof state.power !== 'boolean') throw Error('Invalid initial.power');
 const shaft = {};
 for (const [id, c] of Object.entries(settings)) {
  const v = number(initial[c.field] === undefined ? defaults[c.field] : initial[c.field],
   c.lo, c.hi, 'initial.' + c.field);
  state[c.field] = shaft[id] = quantize(v, c.lo, c.hi, c.step);
  state.winding[id] = (shaft[id] - c.lo) / c.pitch;
 }
 let destroyed = false;
 const target = () => detectorMV({L, R, rsOhm:state.rsOhm, capUF:state.capUF,
  frequencyHz:state.frequencyHz, power:state.power});
 let detector = target(); // A powered initial configuration is already settled.
 function publish() {
  state.xMV = meterReading(detector.xMV);
  state.yMV = meterReading(detector.yMV);
  state.xOverload = Math.abs(detector.xMV) > H.meterLimitMV;
  state.yOverload = Math.abs(detector.yMV) > H.meterLimitMV;
 }
 publish();
 function alive() { if (destroyed) throw Error('World destroyed'); }
 function active() { alive(); if (state.phase !== 'active') throw Error('Session ended'); }
 function turn(id, turns) {
  active();
  if (!Object.hasOwn(settings, id)) return;
  number(turns, -MAX, MAX, 'turns');
  const c = settings[id], previous = shaft[id];
  const accepted = clamp(turns, (c.lo - previous) / c.pitch, (c.hi - previous) / c.pitch);
  shaft[id] = clamp(previous + accepted * c.pitch, c.lo, c.hi);
  state[c.field] = quantize(shaft[id], c.lo, c.hi, c.step);
  state.winding[id] = (shaft[id] - c.lo) / c.pitch;
 }
 function press(id) { active(); if (id === 'power') state.power = !state.power; }
 function advance(seconds) {
  active(); number(seconds, 0, MAX - state.t, 'seconds');
  const input = target();
  detector = {xMV:settle(detector.xMV, input.xMV, seconds),
   yMV:settle(detector.yMV, input.yMV, seconds)};
  state.t += seconds;
  publish();
 }
 function read() {
  alive();
  // Precisely the rendered graduations, no hidden specimen or unsaturated phasors.
  return {power:state.power, rsOhm:state.rsOhm, capUF:state.capUF,
   frequencyHz:state.frequencyHz, xMV:state.xMV, yMV:state.yMV,
   xOverload:state.xOverload, yOverload:state.yOverload};
 }
 function answer(action) {
  active(); keys(action, ['action', 'L', 'R'], 'answer');
  if (action.action !== undefined && action.action !== 'answer') throw Error('Invalid answer action');
  const submittedL = number(action.L, -MAX, MAX, 'L (mH)');
  const submittedR = number(action.R, -MAX, MAX, 'R (ohms)');
  // Identical tolerances and target units to the released experiment.
  const correct = Math.abs(submittedL - L) <= Math.max(2, .03 * L) &&
   Math.abs(submittedR - R) <= Math.max(4, .03 * R);
  state.result = {correct, submitted:{L:submittedL, R:submittedR}};
  state.phase = correct ? 'success' : 'failed';
  return structuredClone(state.result);
 }
 return {state, turn, press, advance, read, answer, destroy() { destroyed = true; }};
}
