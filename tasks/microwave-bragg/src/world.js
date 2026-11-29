import {common, keys, number} from '../shared/validate.js';
import {G, setSpecimen, deleteSpecimen, setPose} from './geometry.js';
import {clamp, makeSpecimen, detectorMV, encoderAngle, playOperator,
 bridgePowerMV, loadedDetectorMV, randomStream, rad, inverseEncoder} from './physics.js';

const TASK = 'microwave-bragg';
const MAX = Number.MAX_VALUE;
const tenth = value => Math.round(value * 10) / 10;

export function createWorld(config) {
 const seed = common(config, TASK);
 const instrument = config.instrument === undefined ? {} : config.instrument;
 keys(instrument, ['variant','hardening'], 'instrument');
 const variant = instrument.variant === undefined
  ? (seed % 2 ? 'wire-grid' : 'dielectric')
  : instrument.variant;
 if (!['wire-grid', 'dielectric'].includes(variant))
  throw Error('Invalid variant');

 const initial = config.initial === undefined ? {} : config.initial;
 keys(initial, ['power', 'crystalDeg', 'receiverDeg','crystalZero','receiverZero',
  'sampleMode', 'polarizationDeg', 'attenuationDB', 'loadKOhm', 'pathMM', 'cellMM'], 'initial');
 if (initial.power !== undefined && typeof initial.power !== 'boolean')
  throw Error('Invalid initial power');

 const crystalDeg = initial.crystalDeg === undefined ? G.crystalMin
  : number(initial.crystalDeg, G.crystalMin, G.crystalMax, 'crystalDeg');
 const receiverDeg = initial.receiverDeg === undefined ? G.receiverMin
  : number(initial.receiverDeg, G.receiverMin, G.receiverMax, 'receiverDeg');

 const state = {
  phase: 'active', action_index: 0, clicks: [], result: null,
  variant,hardening:instrument.hardening===true,sampleMode:initial.sampleMode??'LATTICE', t: 0,
  power: initial.power === undefined ? false : initial.power,
  crystalDeg, receiverDeg, signalMV: 0,
  polarizationDeg: number(initial.polarizationDeg ?? 76, -90, 90, 'polarizationDeg'),
  attenuationDB: number(initial.attenuationDB ?? 0, 0, 30, 'attenuationDB'),
  loadKOhm: initial.loadKOhm ?? 100, monitorMV: 0,
  pathMM: number(initial.pathMM ?? 0, G.bridge.pathMin, G.bridge.pathMax, 'pathMM'),
  cellMM: number(initial.cellMM ?? 0, G.bridge.cellMin, G.bridge.cellMax, 'cellMM'),
  crystalStop: null, receiverStop: null,
  winding: {crystal: 0, receiver: 0, polarization: 0, attenuation: 0, path: 0, cell: 0}
 };
 const modes = ['LATTICE','OUT','MIRROR','DARK','CAL6','CAL24','AIR','CELL'];
 if(!modes.includes(state.sampleMode))throw Error('Invalid sample mode');
 if (!G.detector.loadsKOhm.includes(state.loadKOhm)) throw Error('Invalid detector load');
 const random = randomStream(seed ^ 0x619acd);
 let specimen = setSpecimen(state, {
  ...makeSpecimen(seed, variant,state.hardening),
  crystalZero:number(initial.crystalZero??(state.hardening?5.2:0),-8,8,'crystalZero'),
  receiverZero:number(initial.receiverZero??(state.hardening?-4.3:0),-8,8,'receiverZero'),
  polarizationZero: -18 + 36 * random(),
  detectorGain: 3.2 + 0.4 * random(), detectorOffsetMV: 1.4 + random(),
  ripplePhase: 2 * Math.PI * random(),
  fluidIndex: 1.35 + 0.3 * random(),
  bridgeZeroMM: 1 + 3 * random()
 });
 const shafts = {crystal: crystalDeg, receiver: receiverDeg};
 let pathCarriageMM = state.pathMM;
 let detectorVoltage = 0, monitorVoltage = 0, noise = 0;
 let destroyed = false;

 function alive() {
  if (destroyed) throw Error('World destroyed');
 }
 function active() {
  alive();
  if (state.phase !== 'active') throw Error('Session ended');
 }
 function update() {
  if (!state.hardening) {
   setPose(state, {crystal: state.crystalDeg, receiver: state.receiverDeg, roll: 0});
   state.signalMV = detectorMV(specimen, state.crystalDeg, state.receiverDeg, state.power);
   return;
  }
  setPose(state, {
   crystal: encoderAngle(shafts.crystal, specimen.crystalZero, G.encoders.crystal),
   receiver: encoderAngle(shafts.receiver, specimen.receiverZero, G.encoders.receiver),
   roll: state.polarizationDeg - specimen.polarizationZero
  });
  state.signalMV = tenth(clamp(detectorVoltage + noise, 0, G.detector.railMV));
  state.monitorMV = tenth(monitorVoltage);
 }
 update();

 function turn(id, turns) {
  active();
  if (!['crystal', 'receiver', 'polarization', 'attenuation', 'path', 'cell'].includes(id)) return;
  number(turns, -MAX, MAX, 'turns');
  if (id === 'cell') {
   if (!state.hardening) return;
   const old = state.cellMM;
   const travel = clamp(turns, (G.bridge.cellMin - old) / G.bridge.cellPitch,
    (G.bridge.cellMax - old) / G.bridge.cellPitch);
   state.cellMM = old + travel * G.bridge.cellPitch;
   state.winding.cell += travel;update();return;
  }
  if (id === 'path') {
   if (!state.hardening) return;
   const old = state.pathMM;
   const travel = clamp(turns, (G.bridge.pathMin - old) / G.bridge.pathPitch,
    (G.bridge.pathMax - old) / G.bridge.pathPitch);
   state.pathMM = old + travel * G.bridge.pathPitch;
   state.winding.path += travel;
   pathCarriageMM = playOperator(pathCarriageMM, state.pathMM, G.bridge.backlashMM);
   update();return;
  }
  const crystal = id === 'crystal';
  const auxiliary = id === 'polarization' || id === 'attenuation';
  if (auxiliary && !state.hardening) return;
  const key = auxiliary ? (id === 'polarization' ? 'polarizationDeg' : 'attenuationDB')
   : crystal ? 'crystalDeg' : 'receiverDeg';
  const lo = auxiliary ? (id === 'polarization' ? -90 : 0)
   : crystal ? G.crystalMin : G.receiverMin;
  const hi = auxiliary ? (id === 'polarization' ? 90 : 30)
   : crystal ? G.crystalMax : G.receiverMax;
  const pitch = auxiliary ? (id === 'polarization' ? G.polarizationPitch : G.attenuationPitch)
   : crystal ? G.crystalPitch : G.receiverPitch;
  const old = state[key];
  // Clamp before multiplication: arbitrarily large finite inputs reach a stop
  // without overflow. Winding records actual travel, not demanded overtravel.
  const travel = clamp(turns, (lo - old) / pitch, (hi - old) / pitch);
  state[key] = clamp(old + travel * pitch, lo, hi);
  if (!auxiliary && state.hardening) {
   const previous = shafts[id];
   shafts[id] = playOperator(previous, state[key], G.encoders[id].backlash);
   const stop = state[id + 'Stop'];
   if (stop !== null && travel > 0) {
    const stopShaft = inverseEncoder(stop, G.encoders[id]) + specimen[id + 'Zero'];
    if (previous <= stopShaft && shafts[id] >= stopShaft) {
     shafts[id] = stopShaft;
     state[key] = stopShaft + G.encoders[id].backlash;
    }
   }
  }
  state.winding[id] += (state[key] - old) / pitch;
  update();
 }

 function press(id) {
  active();
  if (state.hardening && ['crystalStop', 'receiverStop'].includes(id)) {
   const axis = id === 'crystalStop' ? 'crystal' : 'receiver';
   const stops = axis === 'crystal' ? [null, 0, 30, 60] : [null, 0, 60, 120];
   const next=stops[(stops.indexOf(state[id]) + 1) % stops.length];
   if(next!==null) {
    const contact=inverseEncoder(next,G.encoders[axis])+specimen[axis+'Zero'];
    if(shafts[axis]>contact+1e-9)return;
   }
   state[id] = next;
   update();return;
  }
  if(id==='sample'&&state.hardening){
   state.sampleMode=modes[(modes.indexOf(state.sampleMode)+1)%modes.length];
   update();return;
  }
  if (id === 'load' && state.hardening) {
   const loads = G.detector.loadsKOhm;
   state.loadKOhm = loads[(loads.indexOf(state.loadKOhm) + 1) % loads.length];
   update();return;
  }
  if (id !== 'power') return;
  state.power = !state.power;
  update();
 }

 function advance(seconds) {
  active();
  number(seconds, 0, MAX, 'seconds');
  const next = number(state.t + seconds, 0, MAX, 'time');
  if (state.hardening) {
   const theta = encoderAngle(shafts.crystal, specimen.crystalZero, G.encoders.crystal);
   const phi = encoderAngle(shafts.receiver, specimen.receiverZero, G.encoders.receiver);
   const polarization = Math.cos(rad(state.polarizationDeg - specimen.polarizationZero)) ** 2;
   const attenuation = 10 ** (-state.attenuationDB / 10);
   const field = bridgePowerMV(specimen, theta, phi, polarization, pathCarriageMM,
    state.cellMM, state.sampleMode);
   const iterations = Math.min(5000, Math.ceil(seconds / 0.02));
   const dt = iterations ? seconds / iterations : 0;
   for (let i = 0; i < iterations; i++) {
    state.t += dt;
    const source = state.power ? (1 - 0.12 * Math.exp(-state.t / 12))
     * (1 + 0.06 * Math.sin(0.31 * state.t + specimen.ripplePhase)
      + 0.015 * Math.sin(1.7 * state.t + specimen.ripplePhase)) : 0;
    const rf = state.sampleMode.startsWith('CAL') ? field : field * source * attenuation;
    const target = loadedDetectorMV(rf, state.loadKOhm, specimen);
    detectorVoltage += (target - detectorVoltage) * -Math.expm1(-dt / G.detector.tau);
    monitorVoltage += (100 * source - monitorVoltage) * -Math.expm1(-dt / G.detector.monitorTau);
    noise = (2 * random() - 1) * G.detector.noiseBoundMV;
   }
  }
  state.t = next;
  update();
 }

 function read() {
  alive();
  return {
   variant: state.variant,sampleMode:state.sampleMode,
   t: state.t,
   power: state.power,
   crystalDeg: tenth(state.crystalDeg),
   receiverDeg: tenth(state.receiverDeg),
   signalMV: state.signalMV,
   ...(state.hardening ? {
    polarizationDeg: tenth(state.polarizationDeg), attenuationDB: tenth(state.attenuationDB),
    loadKOhm: state.loadKOhm, monitorMV: state.monitorMV,
    frequencyGHz: G.frequencyGHz,
    pathMM: tenth(state.pathMM), cellMM: tenth(state.cellMM),
    crystalStop: state.crystalStop, receiverStop: state.receiverStop
   } : {})
  };
 }

 function answer(action) {
  active();
  keys(action, ['action', 'd'], 'answer');
  if (action.action !== undefined && action.action !== 'answer')
   throw Error('Invalid answer action');
  const d = number(action.d, 0, MAX, 'd');
  const tolerance = Math.max(G.toleranceMM, G.toleranceFraction * specimen.d);
  const success = Math.abs(d - specimen.d) <= tolerance;
  state.result = {
   success,
   submitted: {d},
   tolerance: 'max(0.65 mm, 2.2% of true spacing)'
  };
  state.phase = success ? 'success' : 'failed';
  // Do not disclose the true spacing through grading diagnostics.
  return structuredClone(state.result);
 }

 function destroy() {
  if (destroyed) return;
  deleteSpecimen(state);
  specimen = null;
  destroyed = true;
 }

 // action_index and clicks belong to shared/bench-task.js, not this layer.
 return {state, turn, press, advance, read, answer, destroy};
}
