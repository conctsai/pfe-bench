import {common, keys, number} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp, quantize, radiantPower, thermopileMV, relax} from './physics.js';

export function createWorld(config) {
 const seed = common(config, 'greybody-emissivity');
 const instrument = config.instrument === undefined ? {} : config.instrument;
 keys(instrument, ['variant'], 'instrument');
 const variant = instrument.variant === undefined ? (seed % 2 ? 'bench' : 'module') : instrument.variant;
 if (!['bench', 'module'].includes(variant)) throw Error('Invalid instrument.variant');
 const initial = config.initial === undefined ? {} : config.initial;
 keys(initial, ['temperatureC', 'distanceMM', 'heater', 'source', 'shutterOpen'], 'initial');
 const setpointC = initial.temperatureC === undefined ? 80 : number(initial.temperatureC,
  G.temperatureMinC, G.temperatureMaxC, 'initial.temperatureC');
 const distanceMM = initial.distanceMM === undefined ? G.layouts[variant].initialDistanceMM
  : number(initial.distanceMM, G.distanceMinMM, G.distanceMaxMM, 'initial.distanceMM');
 const heater = initial.heater === undefined ? false : initial.heater;
 const shutterOpen = initial.shutterOpen === undefined ? false : initial.shutterOpen;
 if (typeof heater !== 'boolean' || typeof shutterOpen !== 'boolean')
  throw Error('Heater and shutter overrides must be booleans');
 const source = initial.source === undefined ? 'BB' : initial.source;
 if (!['BB', 'SAMPLE'].includes(source)) throw Error('Invalid initial.source');

 let randomState = seed >>> 0;
 const random = () => {
  randomState = (randomState + 0x6d2b79f5) >>> 0;
  let x = randomState;
  x = Math.imul(x ^ (x >>> 15), x | 1);
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
 };
 // Specimen and calibration deviations remain closure-private. No target in state/read().
 const sampleEmissivity = .38 + .48 * random();
 const responsivity = G.responsivityVPerW * (.94 + .12 * random());
 const offsetMV = .04 + .20 * random();
 const ambientC = quantize(20 + 6 * random(), .1);
 const state = {
  phase:'active', action_index:0, clicks:[], result:null, variant, elapsedS:0,
  heater, source, shutterOpen,
  setpointC:quantize(setpointC, .1), distanceMM:quantize(distanceMM, 1),
  blackC:ambientC, sampleC:ambientC, ambientC, detectorMV:offsetMV,
  winding:{temperature:0, distance:0}
 };
 let destroyed = false;
 const alive = () => { if (destroyed) throw Error('World destroyed'); };
 const active = () => { alive(); if (state.phase !== 'active') throw Error('Session ended'); };
 function wind() {
  state.winding.temperature = (state.setpointC - G.temperatureMinC) / G.temperaturePitch;
  state.winding.distance = (state.distanceMM - G.distanceMinMM) / G.distancePitch;
 }
 wind();

 function turn(id, turns) {
  active(); number(turns, -20, 20, 'turns');
  if (id === 'temperature') state.setpointC = quantize(clamp(
   state.setpointC + turns * G.temperaturePitch, G.temperatureMinC, G.temperatureMaxC), .1);
  else if (id === 'distance') state.distanceMM = quantize(clamp(
   state.distanceMM + turns * G.distancePitch, G.distanceMinMM, G.distanceMaxMM), 1);
  else return false;
  wind();
  return true;
 }
 function press(id) {
  active();
  if (id === 'power') state.heater = !state.heater;
  else if (id === 'source') state.source = state.source === 'BB' ? 'SAMPLE' : 'BB';
  else if (id === 'shutter') state.shutterOpen = !state.shutterOpen;
  else return false;
  return true;
 }

 function signal(blackC, sampleC) {
  const powerW = state.shutterOpen ? radiantPower({
   temperatureC:state.source === 'BB' ? blackC : sampleC,
   ambientC, emissivity:state.source === 'BB' ? G.referenceEmissivity : sampleEmissivity,
   radiusMM:G.apertureRadiusMM, distanceMM:state.distanceMM, areaMM2:G.receiverAreaMM2
  }) : 0;
  return thermopileMV(powerW, responsivity, offsetMV);
 }
 function advance(seconds) {
  active(); number(seconds, 0, 120, 'seconds');
  const count = Math.ceil(seconds / .2);
  if (!count) return;
  const dt = seconds / count, target = state.heater ? state.setpointC : ambientC;
  // Exact thermal exponentials and midpoint forcing for the detector convolution.
  for (let i = 0; i < count; i++) {
   const midB = relax(state.blackC, target, dt / 2, G.blackTauS);
   const midS = relax(state.sampleC, target, dt / 2, G.sampleTauS);
   state.detectorMV = relax(state.detectorMV, signal(midB, midS), dt, G.detectorTauS);
   state.blackC = relax(state.blackC, target, dt, G.blackTauS);
   state.sampleC = relax(state.sampleC, target, dt, G.sampleTauS);
  }
  state.elapsedS += seconds;
 }
 function read() {
  alive();
  const overload = Math.abs(state.detectorMV) > G.fullScaleMV;
  return {
   heater:state.heater, source:state.source, shutterOpen:state.shutterOpen,
   setpointC:quantize(state.setpointC, .1), distanceMM:quantize(state.distanceMM, 1),
   blackC:quantize(state.blackC, G.temperatureResolutionC),
   sampleC:quantize(state.sampleC, G.temperatureResolutionC),
   ambientC:quantize(ambientC, G.temperatureResolutionC),
   signalMV:overload ? null : quantize(state.detectorMV, G.signalResolutionMV), overload,
   stable:state.heater && Math.abs(state.blackC - state.setpointC) < .15
    && Math.abs(state.sampleC - state.setpointC) < .15
  };
 }
 function answer(action) {
  active(); keys(action, ['action', 'emissivity'], 'answer');
  if (action.action !== 'answer') throw Error('Invalid answer action');
  // Incorrect finite estimates are evaluated (zero credit), never rejected as validation errors.
  const emissivity = number(action.emissivity, -Number.MAX_VALUE, Number.MAX_VALUE, 'emissivity');
  const ok = emissivity >= 0 && emissivity <= 1
   && Math.abs(emissivity - sampleEmissivity) <= G.emissivityTolerance;
  state.result = {correct:ok, submitted:{emissivity}, checks:{emissivity:ok}};
  state.phase = ok ? 'success' : 'failed';
  return structuredClone(state.result);
 }
 return {state, turn, press, advance, read, answer, destroy() { destroyed = true; }};
}
