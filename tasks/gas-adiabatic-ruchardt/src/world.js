import {common, keys, number} from '../shared/validate.js';
import {
 createTankModel, nativeReadout, METERS, RANGE_MARGIN_KPA
} from './physics.js';

export const TASK_ID = 'gas-adiabatic';

function randomFor(seed) {
 let a = seed >>> 0;
 return () => {
  a = (a + 0x6D2B79F5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
 };
}

export function createWorld(config) {
 const seed = common(config, TASK_ID);
 const instrument = keys(config.instrument ?? {}, ['variant'], 'instrument');
 const initial = keys(config.initial ?? {}, [
  'pressureKPa', 'gasC', 'ambientKPa', 'ambientC', 'vent'
 ], 'initial');
 const variant = instrument.variant ?? 'digital';
 if (!['digital', 'analog'].includes(variant)) throw Error('Invalid variant');

 const random = randomFor(seed);
 // Draw order is independent of initial-condition overrides.
 const hidden = {
  gamma: 1.27 + .38 * random(),
  ventTau: .025 + .035 * random(),
  thermalTau: 10 + 10 * random(),
  gaugeTau: .023 + .004 * random(),
  zeroKPa: -.2 + .4 * random()
 };
 const defaultAmbient = Math.round((100 + 3 * random()) * 100) / 100;
 const defaultRoom = Math.round((20 + 4 * random()) * 10) / 10;
 const defaultExcess = 10 + 6 * random();

 const ambientKPa = number(initial.ambientKPa ?? defaultAmbient,
  80, 110, 'initial.ambientKPa');
 const ambientC = number(initial.ambientC ?? defaultRoom,
  10, 35, 'initial.ambientC');
 const gasC = number(initial.gasC ?? ambientC, -10, 60, 'initial.gasC');
 const lowP = ambientKPa + METERS.pressureMinKPa + RANGE_MARGIN_KPA;
 const highP = ambientKPa + METERS.pressureMaxKPa - RANGE_MARGIN_KPA;
 const pressureKPa = number(initial.pressureKPa ?? ambientKPa + defaultExcess,
  lowP, highP, 'initial.pressureKPa');
 // Keep both the starting and closed-equilibrium readings on the instrument.
 number(pressureKPa * (ambientC + 273.15) / (gasC + 273.15),
  lowP, highP, 'initial equilibrated pressure');
 const vent = initial.vent ?? false;
 if (typeof vent !== 'boolean') throw Error('Invalid initial.vent');

 let model = createTankModel({
  ...hidden, ambientKPa, ambientC, pressureKPa, gasC
 });
 let destroyed = false;
 const budget = config.execution?.actionBudget ?? Infinity;
 const state = {
  phase: 'active', action_index: 0, clicks: [], result: null,
  variant, t: 0, vent, pumpCount: 0,
  gaugeKPa: 0, gasC, ambientKPa, pressureKPa, ambientC
 };

 function live() {
  if (destroyed) throw Error('World destroyed');
 }
 function active() {
  live();
  if (state.phase !== 'active') throw Error('Session ended');
  // The shared bench owns action_index and click logging.
  if (state.action_index > budget) {
   state.phase = 'failed';
   state.result = {success: false, reason: 'Action budget exceeded'};
   return false;
  }
  return true;
 }
 function sync() {
  Object.assign(state, model.sample());
 }
 function controlID(id) {
  if (id !== null && typeof id !== 'string') throw Error('Invalid control id');
 }

 function turn(id, turns) {
  if (!active()) return;
  controlID(id);
  number(turns, -1000, 1000, 'turns');
  // This apparatus has press-operated controls only; misses are harmless.
 }
 function press(id) {
  if (!active()) return;
  controlID(id);
  if (id === 'vent') state.vent = !state.vent;
  else if (id === 'pump' && !state.vent && model.pump()) state.pumpCount++;
  sync();
 }
 function advance(seconds) {
  if (!active()) return;
  number(seconds, 0, 60, 'seconds');
  model.advance(seconds, state.vent);
  state.t += seconds;
  sync();
 }
 function read() {
  live();
  return nativeReadout(state);
 }
 function answer(action) {
  if (!active()) return;
  keys(action, ['action', 'gamma'], 'answer');
  if (action.action !== undefined && action.action !== 'answer')
   throw Error('Invalid answer action');
  const gamma = number(action.gamma, 1, 2, 'gamma');
  const tolerance = variant === 'digital' ? .05 : .08;
  const success = Math.abs(gamma - hidden.gamma) <= tolerance;
  state.phase = success ? 'success' : 'failed';
  state.result = {success, answer: {gamma}};
  return structuredClone(state.result);
 }
 function destroy() {
  destroyed = true;
  model = null;
 }
 sync();
 return {state, turn, press, advance, read, answer, destroy};
}
