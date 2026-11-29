import {common, keys, number} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp, solveCircuit, settle, meterReading, amplifier, inputModes, opticalFlux} from './physics.js';

export function createWorld(config) {
 const seed = common(config, 'diode-iv');
 const instrument = config.instrument ?? {};
 keys(instrument, ['variant'], 'instrument');

 // Default golden configurations: seed 1 bench, seed 4 module.
 const variant = instrument.variant ?? (seed % 2 ? 'bench' : 'module');
 if (!['bench', 'module'].includes(variant)) throw Error('Invalid variant');

 const initial = config.initial ?? {};
 keys(initial, ['biasV','range','power','leakageOhm','temperatureK','thermalOhm','thermalTauS','voltageOffsetV','currentOffsetNA','cubicLeakA','shutterMM','meterErrors','photoResponse'], 'initial');
 const biasV = initial.biasV === undefined ? 0
  : number(initial.biasV, G.voltageMin, G.voltageMax, 'initial.biasV');
 const range = initial.range === undefined ? 'nA' : initial.range;
 if (!['nA', 'uA'].includes(range)) throw Error('Invalid initial.range');
 const power = initial.power === undefined ? false : initial.power;
 if (typeof power !== 'boolean') throw Error('Invalid initial.power');

 // Seeded specimen parameters remain closure-private, including series R.
 let randomState = seed >>> 0;
 function random() {
  randomState = (randomState + 0x6d2b79f5) >>> 0;
  let x = randomState;
  x = Math.imul(x ^ (x >>> 15), x | 1);
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
 }
 const device = Object.freeze({
  leakageOhm: initial.leakageOhm===undefined?Infinity:number(initial.leakageOhm,1e5,1e10,'leakageOhm'),
  thermalOhm:number(initial.thermalOhm??0,0,2e5,'thermalOhm'),
  thermalTauS:number(initial.thermalTauS??16,1,120,'thermalTauS'),
  eta: 1.42 + .49 * random(),
  IsA: (80 + 520 * random()) * 1e-9,
  seriesOhm: 8 + 20 * random(),
  cubicLeakA: number(initial.cubicLeakA ?? 0, 0, 1e-4, 'cubicLeakA'),
  photoAperMW: initial.photoResponse ? (.7 + .6 * random()) * 1e-6 : 0,
  voltageCal: {
   offset: number(initial.voltageOffsetV ?? 0, -.02, .02, 'voltageOffsetV'),
   gain: initial.meterErrors ? .91 + .16 * random() : 1,
   quadratic: initial.meterErrors ? .08 + .08 * random() : 0
  },
  currentCal: Object.fromEntries(['nA', 'uA'].map(r => [r, {
   offset: number(initial.currentOffsetNA ?? 0, -100, 100, 'currentOffsetNA') * 1e-9
    + (initial.meterErrors && r === 'uA' ? (-2 + 4 * random()) * 1e-6 : 0),
   gain: initial.meterErrors ? .9 + .18 * random() : 1,
   quadratic: initial.meterErrors ? -.10 + .20 * random() : 0
  }])),
  surfaceA: (1.4 + 1.1 * random()) * 1e-6,
  surfaceEta: 2.45 + .4 * random(),
  surfaceActivationEV: .21 + .12 * random(),
  photoConductancePerMW: initial.photoResponse ? (3 + 4 * random()) * 1e-6 : 0,
  surfaceSkew: .22 + .12 * random(),
  recombinationA: (300 + 250 * random()) * 1e-9,
  recombinationActivationEV: .28 + .08 * random()
 });

 const sourceV = power ? biasV : 0;
 const temperatureK=number(initial.temperatureK??G.temperatureK,280,400,'temperatureK');
 const shutterMM = number(initial.shutterMM ?? 18, 0, G.optical.travelMM, 'shutterMM');
 const dc = solveCircuit(sourceV, range, device, temperatureK, opticalFlux(shutterMM), 0, power);
 const state = {
  phase: 'active',
  action_index: 0,
  clicks: [],
  result: null,
  variant,
  t: 0,
  biasV,
  sourceV,
  diodeV: dc.diodeV,
  currentA: dc.currentA,
  range,
  power,
  temperatureK, caseK: temperatureK, electronicsK: G.temperatureK,
  inputMode: 'DIODE', shutterMM, held: null, heaterW: 0, referenceLevel: 1,
  polarizationV: 0, noiseSeed: (seed ^ 0xa511e9b3) >>> 0,
  noiseTick: -1, noiseV: 0, noiseI: 0,
  voltageSignal: amplifier(dc.diodeV, 'V', range, G.temperatureK, device),
  capacitorSignal: amplifier(0, 'V', range, G.temperatureK, device),
  currentSignal: amplifier(dc.currentA, 'I', range, G.temperatureK, device),
  winding: {bias: biasV / G.voltagePitch}
 };
 let destroyed = false;

 function alive() {
  if (destroyed) throw Error('World destroyed');
 }
 function active() {
  alive();
  if (state.phase !== 'active') throw Error('Session ended');
 }

 function turn(id, turns) {
  active();
  number(turns, -1e6, 1e6, 'turns');
  if (id === 'shutter') {
   state.shutterMM = clamp(state.shutterMM + turns * G.optical.pitchMM, 0, G.optical.travelMM);
   return true;
  }
  if (id === 'heater') {
   state.heaterW = clamp(state.heaterW + turns * G.heater.pitchW, 0, G.heater.maxW);
   return true;
  }
  if (id === 'reference') {
   state.referenceLevel = clamp(state.referenceLevel + turns * 2, 0, 1);
   return true;
  }
  if (id !== 'bias') return false;
  const next = clamp(
   state.biasV + turns * G.voltagePitch, G.voltageMin, G.voltageMax
  );
  state.biasV = next;
  // Absolute shaft winding referenced to zero volts, with physical stops.
  state.winding.bias = next / G.voltagePitch;
  return true;
 }

 function press(id) {
  active();
  if (id === 'input') state.inputMode = inputModes[(inputModes.indexOf(state.inputMode) + 1) % inputModes.length];
  else if (id === 'range') state.range = state.range === 'nA' ? 'uA' : 'nA';
  else if (id === 'power') state.power = !state.power;
  else return false;
  // Switching changes targets/burden immediately; no implicit elapsed time.
  return true;
 }

 function advance(seconds) {
  active();
  number(seconds, 0, 3600, 'seconds');
  settle(state, seconds, device);
  state.t += seconds;
 }

 function read() {
  alive();
  return meterReading(state);
 }

 function pick(id) { active(); state.held = id === 'blade' ? id : null; }
 function move(delta) {
  active();
  if (state.held === 'blade')
   state.shutterMM = clamp(state.shutterMM + delta[0], 0, G.optical.travelMM);
 }
 function release() { active(); state.held = null; }

 function answer(action) {
  active();
  keys(action, ['action', 'eta', 'Is'], 'answer');
  if (action.action !== undefined && action.action !== 'answer')
   throw Error('Invalid answer action');
  // Finite but physically incorrect estimates are graded, not rejected.
  const eta = number(action.eta, -Number.MAX_VALUE, Number.MAX_VALUE, 'eta');
  const Is = number(action.Is, -Number.MAX_VALUE, Number.MAX_VALUE, 'Is');
  const trueIsNA = device.IsA * 1e9;
  const etaOK = Math.abs(eta - device.eta)
   <= Math.max(.045, .04 * device.eta);
  const IsOK = Math.abs(Is - trueIsNA)
   <= Math.max(12, .06 * trueIsNA);
  const correct = etaOK && IsOK;
  state.result = {
   correct,
   submitted: {eta, Is},
   checks: {eta: etaOK, Is: IsOK}
  };
  state.phase = correct ? 'success' : 'failed';
  return structuredClone(state.result);
 }

 return {
  state, turn, press, advance, read, answer, pick, move, release,
  destroy() { destroyed = true; }
 };
}
