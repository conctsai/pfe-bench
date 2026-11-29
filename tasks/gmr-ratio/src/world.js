// gmr-ratio/world.js
import {common, keys, number} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp, fieldFromCurrent, HALL_FIELD_RATIO, sampleVoltage, settle} from './physics.js';

function boolean(v, name) {
 if (typeof v !== 'boolean') throw Error('Invalid ' + name);
 return v;
}

function generator(seed) {
 let s = seed >>> 0;
 return () => {
  let z = s = (s + 0x6D2B79F5) >>> 0;
  z = Math.imul(z ^ (z >>> 15), z | 1);
  z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
  return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
 };
}

const rounded = (v, digits) => Number(v.toFixed(digits)) || 0;

export function createWorld(config) {
 const seed = common(config, 'gmr-ratio');
 const instrument = keys(
  config.instrument === undefined ? {} : config.instrument,
  ['variant'], 'instrument'
 );
 const initial = keys(
  config.initial === undefined ? {} : config.initial,
  ['setA', 'fieldOn', 'senseOn'], 'initial'
 );
 // Defaults give seed 1 spin-valve and seed 4 multilayer.
 const variant = instrument.variant === undefined
  ? (seed % 2 ? 'spin-valve' : 'multilayer')
  : instrument.variant;
 if (!['spin-valve', 'multilayer'].includes(variant))
  throw Error('Invalid variant');

 const setA = initial.setA === undefined ? 0 :
  number(initial.setA, G.currentMin, G.currentMax, 'initial.setA');
 const fieldOn = initial.fieldOn === undefined ? false :
  boolean(initial.fieldOn, 'initial.fieldOn');
 const senseOn = initial.senseOn === undefined ? false :
  boolean(initial.senseOn, 'initial.senseOn');

 // Never expose these parameters through state, read(), or the grade.
 const random = generator(seed);
 const specimen = Object.freeze({
  RP: 95 + 125 * random(),
  g: .085 + .100 * random(),
  Bs: 3.6 + 4.1 * random(),
  B0: -.25 + .5 * random()
 });

 // Initial overrides describe an equilibrated starting apparatus.
 const initialA = fieldOn ? setA : 0;
 const initialB = fieldFromCurrent(initialA);
 let dynamics = {
  currentA: initialA,
  hallMT: initialB*HALL_FIELD_RATIO,
  voltageMV: senseOn ? sampleVoltage(initialB, specimen, variant) : null
 };
 let destroyed = false;
 const state = {
  phase: 'active', action_index: 0, clicks: [], result: null,
  variant, t: 0, fieldOn, senseOn, setA,
  currentA: initialA,
  fieldMT: 0,
  sampleMV: null,
  winding: {current: setA / G.currentPitch}
 };

 function publish() {
  state.currentA = dynamics.currentA;
  state.fieldMT = rounded(dynamics.hallMT/HALL_FIELD_RATIO, G.fieldDecimals);
  state.sampleMV = state.senseOn
   ? rounded(dynamics.voltageMV, G.voltageDecimals) : null;
 }
 function active() {
  if (destroyed) throw Error('World destroyed');
  if (state.phase !== 'active') throw Error('Session ended');
 }
 publish();

 function turn(id, turns) {
  active();
  number(turns, -Number.MAX_VALUE, Number.MAX_VALUE, 'turns');
  if (id !== 'current') return false;
  // Positive clockwise increases signed current; mechanical end stops clamp.
  state.setA = clamp(
   state.setA + turns * G.currentPitch, G.currentMin, G.currentMax
  );
  state.winding.current = state.setA / G.currentPitch;
  return true;
 }

 function press(id) {
  active();
  if (id === 'field') {
   state.fieldOn = !state.fieldOn;
  } else if (id === 'sense') {
   state.senseOn = !state.senseOn;
   // A newly enabled voltage channel starts discharged.
   dynamics.voltageMV = state.senseOn ? 0 : null;
   publish();
  } else return false;
  return true;
 }

 function advance(seconds) {
  active();
  number(seconds, 0, Number.MAX_VALUE, 'seconds');
  const nextTime = number(state.t + seconds, 0, Number.MAX_VALUE, 'time');
  dynamics = settle(
   dynamics, state.fieldOn ? state.setA : 0,
   state.senseOn, seconds, specimen, variant
  );
  state.t = nextTime;
  publish();
 }

 // Native readings only: no resistance, magnetization, saturation flags or fit.
 function read() {
  if (destroyed) throw Error('World destroyed');
  return {
   t: state.t,
   fieldOn: state.fieldOn,
   senseOn: state.senseOn,
   currentA: rounded(state.currentA, G.currentDecimals),
   fieldMT: state.fieldMT,
   sampleMV: state.sampleMV,
   senseMA: G.senseMA
  };
 }

 function answer(action) {
  active();
  keys(action, ['action', 'MR', 'Bs'], 'answer');
  if (action.action !== undefined && action.action !== 'answer')
   throw Error('Invalid answer action');
  const MR = number(action.MR, 0, Number.MAX_VALUE, 'MR');
  const Bs = number(action.Bs, 0, Number.MAX_VALUE, 'Bs');
  const mrOK = Math.abs(MR - 100 * specimen.g) <=
   Math.max(.45, .05 * 100 * specimen.g);
  const bsOK = Math.abs(Bs - specimen.Bs) <=
   Math.max(.3, .06 * specimen.Bs);
  const ok = mrOK && bsOK;
  state.result = {
   ok, submitted: {MR, Bs}, checks: {MR: mrOK, Bs: bsOK}
  };
  state.phase = ok ? 'success' : 'failed';
  return structuredClone(state.result);
 }

 function destroy() { destroyed = true; }
 return {state, turn, press, advance, read, answer, destroy};
}
