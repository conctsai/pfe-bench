import {common, keys, number} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp, settleField, createModel} from './physics.js';
import {ATTACHMENT, STATIC_SITE, createAttachment} from './local-field.js';
import {createAcquisition} from './dispersion-acquisition.js';

const MAX = Number.MAX_VALUE;

export function createWorld(config) {
 const seed = common(config, 'cw-nmr');
 const instrument = keys(
  config.instrument === undefined ? {} : config.instrument,
  ['variant'], 'instrument'
 );
 const variant = instrument.variant === undefined
  ? (seed % 2 ? 'absorption' : 'dispersion')
  : instrument.variant;
 if (!['absorption', 'dispersion'].includes(variant))
  throw Error('Invalid variant');

 const initial = keys(
  config.initial === undefined ? {} : config.initial,
  ['power', 'setFieldT', 'frequencyMHz', 'residualFieldT'], 'initial'
 );
 const power = initial.power === undefined ? false : initial.power;
 if (typeof power !== 'boolean') throw Error('Invalid initial power');

 const setFieldT = number(
  initial.setFieldT === undefined ? .32 : initial.setFieldT,
  G.fieldMin, G.fieldMax, 'initial setFieldT'
 );
 const frequencyMHz = number(
  initial.frequencyMHz === undefined ? 8 : initial.frequencyMHz,
  G.frequencyMin, G.frequencyMax, 'initial frequencyMHz'
 );

 const residual = number(initial.residualFieldT === undefined ? 0 : initial.residualFieldT,
  ATTACHMENT.minT, ATTACHMENT.maxT, 'initial residualFieldT');
 const attachment = createAttachment(residual, STATIC_SITE);
 const model = createModel(seed, variant, attachment);
 // Uniform coil field and attachment strength stay out of measurement state.
 let uniformFieldT = setFieldT, destroyed = false;
 const state = {
  phase: 'active',
  action_index: 0,
  clicks: [],
  result: null,
  variant,
  t: 0,
  power,
  setFieldT,
  fieldT: setFieldT + attachment.hallX,
  trimAttachment: residual !== 0,
  frequencyMHz,
  signalMV: model.signal(setFieldT, frequencyMHz, power),
  // Revolutions relative to each calibrated lower stop.
  winding: {
   field: (setFieldT - G.fieldMin) / G.fieldPitch,
   frequency: (frequencyMHz - G.frequencyMin) / G.frequencyPitch
  }
 };

 const acquisition = variant === 'dispersion' ? createAcquisition(state, model, uniformFieldT, dt => {
  const midpoint = settleField(uniformFieldT, state.setFieldT, dt / 2);
  uniformFieldT = settleField(uniformFieldT, state.setFieldT, dt);
  state.fieldT = uniformFieldT + attachment.hallX;
  return midpoint;
 }) : null;

 function available() {
  if (destroyed) throw Error('World destroyed');
 }
 function active() {
  available();
  if (state.phase !== 'active') throw Error('Session ended');
 }
 function refresh() {
  state.fieldT = uniformFieldT + attachment.hallX;
  if (!acquisition) state.signalMV = model.signal(uniformFieldT, state.frequencyMHz, state.power);
 }

 function turn(id, turns) {
  active();
  if (id !== 'field' && id !== 'frequency') {
   if (acquisition && ['phase', 'span', 'cursorA', 'cursorB'].includes(id)) {
    number(turns, -MAX, MAX, 'turns'); acquisition.turn(id, turns);
   }
   return;
  }
  number(turns, -MAX, MAX, 'turns');
  if (id === 'field') {
   state.setFieldT = clamp(
    state.setFieldT + turns * G.fieldPitch, G.fieldMin, G.fieldMax
   );
   state.winding.field = (state.setFieldT - G.fieldMin) / G.fieldPitch;
  } else {
   state.frequencyMHz = clamp(
    state.frequencyMHz + turns * G.frequencyPitch,
    G.frequencyMin, G.frequencyMax
   );
   if (acquisition) {
    state.frequencyMHz = Number(state.frequencyMHz.toFixed(G.digits.frequencyMHz));
    acquisition.changed();
   }
   state.winding.frequency =
    (state.frequencyMHz - G.frequencyMin) / G.frequencyPitch;
  }
  // No implicit elapsed time. The acquired receiver evolves only in wait;
  // the original absorption fixture retains its quasistatic RF response.
  refresh();
 }

 function press(id) {
  active();
  if (acquisition?.press(id)) return;
  if (id !== 'power') return;
  state.power = !state.power;
  acquisition?.changed();
  refresh();
 }

 function advance(seconds) {
  active();
  number(seconds, 0, MAX, 'seconds');
  const nextT = number(state.t + seconds, 0, MAX, 'elapsed time');
  if (acquisition) acquisition.advance(seconds);
  else uniformFieldT = settleField(uniformFieldT, state.setFieldT, seconds);
  state.t = nextT;
  refresh();
 }

 function read() {
  available();
  // Only native digital readings and neutral device/control state. Neither
  // the applied-field truth nor the private attachment calibration is exposed.
  if (acquisition) return {variant: state.variant, power: state.power,
   fieldT: Number(state.fieldT.toFixed(G.digits.fieldT)),
   frequencyMHz: Number(state.frequencyMHz.toFixed(G.digits.frequencyMHz)),
   signalMV: Number(state.signalMV.toFixed(G.digits.signalMV)), ...acquisition.read()};
  return {t: state.t, variant: state.variant, power: state.power,
   setFieldT: state.setFieldT,
   fieldT: Number(state.fieldT.toFixed(G.digits.fieldT)),
   frequencyMHz: Number(state.frequencyMHz.toFixed(G.digits.frequencyMHz)),
   signalMV: Number(state.signalMV.toFixed(G.digits.signalMV))};
 }

 function answer(action) {
  active();
  keys(action, ['action', 'gamma'], 'answer');
  if (action.action !== undefined && action.action !== 'answer')
   throw Error('Invalid answer action');
  const gamma = number(action.gamma, 0, MAX, 'gamma');
  const success = model.accepts(gamma);
  state.result = {success, submitted: {gamma}, unit: 'MHz/T'};
  state.phase = success ? 'success' : 'failed';
  return structuredClone(state.result);
 }

 function destroy() {
  destroyed = true;
 }

 // action_index and clicks are maintained by shared/bench-task.js.
 return {state, turn, press, advance, read, answer, destroy};
}
