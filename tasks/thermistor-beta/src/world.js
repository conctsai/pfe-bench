import {common, keys, number} from '../shared/validate.js';
import {G} from './geometry.js';
import {probeCircuit} from './lead.js';
import {WELL,advanceWell} from './thermowell.js';
import {clamp,resistanceOhm} from './physics.js';

function randomSource(seed) {
 let a = seed >>> 0;
 return () => {
  a = (a + 0x6D2B79F5) >>> 0;
  let x = Math.imul(a ^ (a >>> 15), a | 1);
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
 };
}

export function createWorld(config) {
 const seed = common(config, G.taskId);
 const instrument = keys(
  config.instrument === undefined ? {} : config.instrument,
  ['variant'], 'instrument'
 );
 const variant = instrument.variant === undefined
  ? (seed % 2 ? 'digital' : 'analog')
  : instrument.variant;
 if (!['digital', 'analog'].includes(variant)) {
  throw Error('Invalid variant');
 }

 const initial = keys(
  config.initial === undefined ? {} : config.initial,
  ['ambientC', 'bathC', 'temperatureC', 'targetC', 'heater'], 'initial'
 );
 const initialNumber = (key, fallback, lo, hi) =>
  number(initial[key] === undefined ? fallback : initial[key], lo, hi, key);

 const ambientC = initialNumber(
  'ambientC', G.ambientDefaultC, G.ambientMinC, G.ambientMaxC
 );
 // A single initial temperature override initializes both thermal stages.
 const bathC = initialNumber(
  'bathC',
  initial.temperatureC === undefined ? ambientC : initial.temperatureC,
  G.targetMin, G.targetMax
 );
 const temperatureC = initialNumber(
  'temperatureC', bathC, G.targetMin, G.targetMax
 );
 const targetC = initialNumber(
  'targetC', G.initialTargetC, G.targetMin, G.targetMax
 );
 if (initial.heater !== undefined && typeof initial.heater !== 'boolean') {
  throw Error('Invalid heater');
 }

 // Targets stay closure-private: never copied into state, read(), or result.
 const random = randomSource(seed);
 const betaK = 2900 + 1400 * random();
 const r25KOhm = 7 + 6 * random();
 const resistanceAtC = c => resistanceOhm(c, betaK, r25KOhm * 1000);

 const state = {
  phase: 'active',
  action_index: 0,
  clicks: [],
  result: null,
  variant,
  t: 0,
  targetC,
  bathC,
  temperatureC,
  shortClosed: false,
  ntcConnected: true,
  meterInput: 'bridge',
  ptDepthMM: WELL.initialDepthMM,
  ptHigh: true,
  rtdTemperatureC: ambientC,
  voltageMV: probeCircuit(resistanceAtC(temperatureC),false,true,ambientC,'bridge').selectedMV,
  heater: initial.heater === undefined ? false : initial.heater,
  winding: {set: 0,depth:0},
  ambientC
 };
 let destroyed = false;

 function active() {
  if (destroyed) throw Error('World destroyed');
  if (state.phase !== 'active') throw Error('Session ended');
 }

 function turn(id, turns) {
  active();
  number(turns, -Infinity, Infinity, 'turns');
  if(id==='depth') {
   const old=state.ptDepthMM;
   state.ptDepthMM=clamp(old+WELL.pitchMM*turns,WELL.minDepthMM,WELL.maxDepthMM);
   state.winding.depth+=(state.ptDepthMM-old)/WELL.pitchMM;
   return true;
  }
  if (id !== 'set') return false;
  const oldTarget = state.targetC;
  state.targetC = clamp(
   oldTarget + G.setPitch * turns, G.targetMin, G.targetMax
  );
  // Mechanical stops: only actual shaft travel is recorded.
  state.winding.set += (state.targetC - oldTarget) / G.setPitch;
  return true;
 }

 function updateVoltage() {
  // Store only the selected physical input, not an unrendered second voltage.
  state.voltageMV = probeCircuit(resistanceAtC(state.temperatureC),
   state.shortClosed,state.ntcConnected,state.ambientC,state.meterInput).selectedMV;
 }

 function press(id) {
  active();
  if (id === 'heater') state.heater = !state.heater;
  else if (id === 'short') state.shortClosed = !state.shortClosed;
  else if (id === 'link') state.ntcConnected = !state.ntcConnected;
  else if (id === 'select') state.meterInput = state.meterInput === 'bridge' ? 'diode' : 'bridge';
  else if (id === 'pt-current') state.ptHigh = !state.ptHigh;
  else return false;
  updateVoltage();
  return true;
 }

 function advance(seconds) {
  active();
  number(seconds, 0, 30, 'seconds');
  const next = advanceWell(state,seconds,resistanceAtC,
   r=>probeCircuit(r,state.shortClosed,state.ntcConnected,state.ambientC,state.meterInput).ntcPowerW);
  state.bathC = next.bathC;
  state.temperatureC = next.temperatureC;
  state.rtdTemperatureC = next.rtdTemperatureC;
  state.t += seconds;
  updateVoltage();
 }

 // Internal operator/reference observation; no target parameters or inverse fit.
 function read() {
  return structuredClone(state);
 }

 function answer(action) {
  active();
  keys(action, ['action', 'beta', 'R25'], 'answer');
  if (action.action !== undefined && action.action !== 'answer') {
   throw Error('Invalid answer action');
  }
  const beta = number(action.beta, -Infinity, Infinity, 'beta');
  const R25 = number(action.R25, -Infinity, Infinity, 'R25');
  const passed =
   Math.abs(beta - betaK) <= Math.max(70, .03 * betaK) &&
   Math.abs(R25 - r25KOhm) <= Math.max(.20, .03 * r25KOhm);

  state.phase = passed ? 'success' : 'failed';
  // No truth values, errors, or target-dependent tolerances are disclosed.
  state.result = {score: passed ? 1 : 0};
  return {...state.result};
 }

 function destroy() {
  destroyed = true;
 }

 return {state, turn, press, advance, read, answer, destroy};
}
