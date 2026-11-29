import {common, keys, number} from '../shared/validate.js';
import {G} from './geometry.js';
import {
  clamp, compartmentPressure, oilHeadKPa, bridgeNetwork, opticalMM,
  backlashDrive, roundTo, quasiStaticWork, barrelScale, platinumOHM, adiabaticCompartments,
} from './physics.js';

const CHANNELS = ['BRIDGE', 'EXC', 'HEAD', 'SHORT', 'ARM', 'LOAD'];
const INPUTS = ['GAS', '80', '160', '240'];
const OPTICAL_INPUTS = ['LIVE', 'ZERO', 'MID', 'SPAN'];
const PROBES = ['BODY', 'SHELL', 'LINE', 'COLD', 'HOT', 'ICE', 'SHORT'];
const LINE_BATHS = ['ambient', 'cold', 'hot'];

// Exactly the quantized numerical values printed on the physical instruments.
export function visibleReadings(state) {
  const channel = state.meterChannel;
  return {
    channel,
    meter: channel === 'BRIDGE' ? roundTo(state.bridgeSignalMV + state.noiseMV, .01) :
      channel === 'EXC' ? roundTo(state.excitationV, .001) :
        channel === 'HEAD' ? roundTo(state.headV, .001) :
          channel === 'SHORT' ? roundTo(state.electricalZeroMV, .01) :
            roundTo(channel === 'ARM' ? G.bridgeArmOHM : G.meterInputOHM, .1),
    unit: ['EXC', 'HEAD'].includes(channel) ? 'V' : ['ARM', 'LOAD'].includes(channel) ? 'ohm' : 'mV',
    opticMM: roundTo(state.opticMM + state.opticNoiseMM, .01),
    opticalInput: state.opticalInput,
    pressureInput: state.pressureMode,
    probeInput: state.probeInput,
    probeOHM: roundTo(state.probeOHM + state.probeNoiseOHM, .001),
    probeCurrentMA: roundTo(state.probeCurrentMA, .01),
    headMM: roundTo(state.headMM, .1),
    yawDegrees: roundTo(state.yawDegrees, .1),
    bath: state.bath,
    lineBath: state.lineBath,
    heater: state.heater,
    jawMM: roundTo(state.jawMM + state.jawZeroMM + state.jawNoiseMM, .001),
    rodInserted: state.rodInserted,
  };
}

export function createWorld(config) {
  const seed = common(config, 'heat-engine-pv');
  const instrument = keys(config.instrument ?? {}, ['variant', 'hardening'], 'instrument');
  const variant = instrument.variant ?? 'xy';
  if (!['xy', 'gauges'].includes(variant)) throw Error('Invalid variant');
  const hardening = instrument.hardening ?? false;
  if (typeof hardening !== 'boolean') throw Error('Invalid hardening');
  const initial = keys(config.initial ?? {}, ['volumeML', 'bath'], 'initial');
  const volumeML = initial.volumeML === undefined ? G.cycleMin :
    number(initial.volumeML, G.volumeMin, G.volumeMax, 'initial.volumeML');
  const bath = initial.bath ?? 'cold';
  if (!['cold', 'hot'].includes(bath)) throw Error('Invalid initial.bath');
  let randomState = seed >>> 0;
  function random() {
    randomState = (randomState + 0x6D2B79F5) >>> 0;
    let z = randomState;
    z = Math.imul(z ^ (z >>> 15), z | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  }

  // Preserve the original charge, reservoir draws, dead volume and target.
  const nR = .019 + .005 * random();
  const coldK = 291 + 14 * random();
  const hotK = 370 + 34 * random();
  const deadML = hardening ? 24 + 14 * random() : 0;
  const calibration = hardening ? {
    zero: -8 + 16 * random(), gain: .64 + .14 * random(),
    curve: .06 + .06 * random(), thermal: .28 + .17 * random(),
  } : {zero: 0, gain: 1, curve: 0, thermal: 0};
  const optical = hardening ? {zero: .6 + .8 * random(), gain: .78 + .16 * random()} :
    {zero: 0, gain: 1};
  const slackML = hardening ? .7 + .5 * random() : 0;
  const stiffnessNMM = hardening ? 160 + 80 * random() : Infinity;
  const targetWorkJ = quasiStaticWork(nR, coldK, hotK, G.cycleMin, G.cycleMax, deadML);
  const toleranceJ = Math.max(.035, .06 * targetWorkJ);
  calibration.thermalGain = hardening ? .004 + .003 * random() : 0;
  calibration.thermalCurve = hardening ? .0008 + .001 * random() : 0;
  const wireOHM = hardening ? 85 + 65 * random() : 0;
  const probeLeadOHM = hardening ? .8 + .8 * random() : 0;
  const probeHeatKW = hardening ? 100 + 80 * random() : 0;
  const probeCurrentGain = hardening ? .99 + .02 * random() : 1;
  const initialShellK = bath === 'cold' ? coldK : hotK;
  const initialScale = barrelScale(initialShellK);
  const initialCommandML = clamp(volumeML / initialScale ** 2,
    G.volumeMin * initialScale, G.volumeMax * initialScale);
  const state = {
    phase: 'active', action_index: 0, clicks: [], result: null,
    variant, hardening, t: 0, volumeML: initialCommandML * initialScale ** 2,
    temperatureK: bath === 'cold' ? coldK : hotK,
    lineK: G.referenceK, lineJacketK: G.referenceK, lineBath: 'ambient',
    jacketK: initialShellK, shellK: initialShellK, rodK: initialShellK,
    bodyK: 300, coldK, hotK, bath, heater: false, selected: null,
    pressureMode: 'GAS', meterChannel: 'BRIDGE', opticalInput: 'LIVE',
    excitationSettingV: hardening ? 3.7 + .4 * random() : 5,
    excitationV: 5, electricalZeroMV: hardening ? -1.7 + 3.4 * random() : 0,
    bridgeSignalMV: 0, headV: 0, wireK: 300,
    noiseMV: 0, opticMM: 0, opticNoiseMM: 0,
    probeInput: 'BODY', probeHigh: true, probeCurrentMA: 8 * probeCurrentGain,
    probeOHM: 0, probeNoiseOHM: 0, probeSensorK: {
      BODY: 300, SHELL: initialShellK, LINE: G.referenceK,
      COLD: coldK, HOT: hotK, ICE: 273.15,
    },
    headMM: hardening ? 205 : 155, yawDegrees: hardening ? 19 : 0,
    jawMM: 44, jawCommandMM: 44, jawZeroMM: hardening ? .016 * (2 * random() - 1) : 0,
    jawNoiseMM: 0, rodInserted: true,
    commandML: initialCommandML, driveML: initialCommandML,
    faceMM: initialCommandML * 1000 / G.pistonAreaMM2,
    lineBulbRadiusMM: deadML ? Math.cbrt(3 * (deadML - 2) * 1000 / (4 * Math.PI)) : 0,
    winding: {piston: (initialCommandML - G.volumeMin) / G.volumePitch},
  };
  let destroyed = false;
  function active() {
    if (destroyed) throw Error('World destroyed');
    if (state.phase !== 'active') throw Error('Session ended');
  }
  const gasPressure = () => compartmentPressure(nR, state.temperatureK, state.lineK, state.volumeML, deadML);
  function bridgeTarget() {
    const p = state.pressureMode === 'GAS' ?
      gasPressure() - oilHeadKPa(state.headMM, state.bodyK) : Number(state.pressureMode);
    const lead = wireOHM * (1 + .0039 * (state.wireK - G.referenceK));
    const circuit = bridgeNetwork(p, state.bodyK, state.excitationV, state.electricalZeroMV, calibration, lead);
    state.headV = circuit.headV;
    return circuit.signalMV;
  }
  function opticalTarget() {
    const travel = state.opticalInput === 'ZERO' ? 0 :
      state.opticalInput === 'MID' ? G.referenceSpanMM / 2 :
        state.opticalInput === 'SPAN' ? G.referenceSpanMM :
          state.faceMM - G.volumeMin * 1000 / G.pistonAreaMM2;
    state.opticMM = opticalMM(travel, state.yawDegrees, optical);
  }
  function probeTarget() {
    const lead = 2 * probeLeadOHM * (1 + .0039 * (state.wireK - G.referenceK));
    state.probeOHM = lead + (state.probeInput === 'SHORT' ? 0 :
      platinumOHM(state.probeSensorK[state.probeInput]));
  }
  state.excitationV = state.excitationSettingV;
  state.bridgeSignalMV = bridgeTarget();
  opticalTarget();
  probeTarget();

  function turn(id, turns) {
    active();
    number(turns, -20, 20, 'turns');
    if (id === 'excitation') {
      state.excitationSettingV = clamp(state.excitationSettingV + .25 * turns, 3.2, 5.5);
      return true;
    }
    if (id === 'jaw') {
      state.jawCommandMM = clamp(state.jawCommandMM + turns, 0, 50);
      return true;
    }
    if (id !== 'piston') return false;
    state.commandML = clamp(state.commandML + turns * G.volumePitch, 44, 105);
    state.driveML = backlashDrive(state.commandML, state.driveML, slackML);
    state.winding.piston = (state.commandML - G.volumeMin) / G.volumePitch;
    return true;
  }
  function press(id) {
    active();
    if (id === 'bath') state.bath = state.bath === 'cold' ? 'hot' : 'cold';
    else if (id === 'line-bath') state.lineBath = LINE_BATHS[(LINE_BATHS.indexOf(state.lineBath) + 1) % LINE_BATHS.length];
    else if (id === 'reference') state.pressureMode = INPUTS[(INPUTS.indexOf(state.pressureMode) + 1) % INPUTS.length];
    else if (id === 'meter') state.meterChannel = CHANNELS[(CHANNELS.indexOf(state.meterChannel) + 1) % CHANNELS.length];
    else if (id === 'optical') {
      state.opticalInput = OPTICAL_INPUTS[(OPTICAL_INPUTS.indexOf(state.opticalInput) + 1) % OPTICAL_INPUTS.length];
      opticalTarget();
    } else if (id === 'heater') state.heater = !state.heater;
    else if (id === 'probe') {
      state.probeInput = PROBES[(PROBES.indexOf(state.probeInput) + 1) % PROBES.length];
      probeTarget();
    } else if (id === 'probe-current') {
      state.probeHigh = !state.probeHigh;
      state.probeCurrentMA = (state.probeHigh ? 8 : 2) * probeCurrentGain;
    } else if (id === 'rod') {
      if (!state.rodInserted && state.jawMM < 40 * barrelScale(state.rodK) + .2) return false;
      state.rodInserted = !state.rodInserted;
    }
    else return false;
    return true;
  }
  function pick(id) {
    active();
    state.selected = ['head', 'optical-head'].includes(id) ? id : null;
  }
  function move(delta) {
    active();
    if (state.selected !== 'head') return false;
    state.headMM = clamp(state.headMM + delta[2], G.takeoffHeightMM, 240);
    return true;
  }
  function rotate(action) {
    active();
    if (state.selected !== 'optical-head') return false;
    state.yawDegrees = clamp(state.yawDegrees + action.yaw, -30, 30);
    opticalTarget();
    return true;
  }
  function release() { active(); state.selected = null; }
  function advance(seconds) {
    active();
    number(seconds, 0, 30, 'seconds');
    if (!seconds) return false;
    const count = Math.ceil(seconds / .02), dt = seconds / count;
    for (let i = 0; i < count; i++) {
      const p = gasPressure();
      const reservoir = state.bath === 'cold' ? coldK : hotK;
      state.jacketK += (reservoir - state.jacketK) * -Math.expm1(-dt / 3);
      state.shellK += (state.jacketK - state.shellK) * -Math.expm1(-dt / 8);
      state.rodK += (state.jacketK - state.rodK) * -Math.expm1(-dt / 5);
      // Pressure elastically loads the screw; rigid calibrated stops bound the
      // overdamped carriage, including while reservoir temperature is changing.
      const scale = barrelScale(state.shellK), area = G.pistonAreaMM2 * scale ** 2;
      const contactMM = state.rodInserted ? 40 * barrelScale(state.rodK) : 0;
      state.jawMM = Math.max(contactMM, state.jawMM +
        (Math.max(contactMM, state.jawCommandMM) - state.jawMM) * -Math.expm1(-dt / .2));
      const loadMM = (p - 101.325) * area / 1000 / stiffnessNMM;
      const minMM = G.volumeMin * 1000 / G.pistonAreaMM2 * scale;
      const maxMM = G.volumeMax * 1000 / G.pistonAreaMM2 * scale;
      const goalMM = clamp(state.driveML * 1000 / G.pistonAreaMM2 + loadMM, minMM, maxMM);
      const oldML = state.volumeML;
      state.faceMM = clamp(state.faceMM + (goalMM - state.faceMM) *
        -Math.expm1(-dt / G.mechanicsTauS), minMM, maxMM);
      state.volumeML = state.faceMM * area / 1000;
      const compressed = adiabaticCompartments(nR, state.temperatureK, state.lineK,
        oldML, state.volumeML, deadML);
      state.temperatureK = compressed.gasK;
      state.lineK = compressed.lineK;
      state.temperatureK += (state.jacketK - state.temperatureK) * -Math.expm1(-dt / G.thermalTauS);
      const lineReservoir = state.lineBath === 'ambient' ? G.referenceK :
        state.lineBath === 'cold' ? coldK : hotK;
      state.lineJacketK += (lineReservoir - state.lineJacketK) * -Math.expm1(-dt / 5);
      state.lineK += (state.lineJacketK - state.lineK) * -Math.expm1(-dt / G.lineThermalTauS);
      const bodyTarget = 300 + .23 * (state.jacketK - 300) + (state.heater ? 30 : 0);
      state.bodyK += (bodyTarget - state.bodyK) * -Math.expm1(-dt / 4);
      state.wireK += (state.bodyK - state.wireK) * -Math.expm1(-dt / 2);
      const supplyTarget = state.excitationSettingV * (1 - .0008 * (state.bodyK - 300));
      state.excitationV += (supplyTarget - state.excitationV) * -Math.expm1(-dt / .4);
      state.bridgeSignalMV += (bridgeTarget() - state.bridgeSignalMV) *
        -Math.expm1(-dt / G.pressureTauS);
      const probeSources = {
        BODY: state.bodyK, SHELL: state.shellK, LINE: state.lineK,
        COLD: coldK, HOT: hotK, ICE: 273.15,
      };
      for (const id of Object.keys(probeSources)) {
        const currentA = id === state.probeInput ? state.probeCurrentMA / 1000 : 0;
        const sensorK = state.probeSensorK[id];
        const targetK = probeSources[id] + probeHeatKW * currentA ** 2 * platinumOHM(sensorK);
        state.probeSensorK[id] += (targetK - sensorK) * -Math.expm1(-dt / .6);
      }
    }
    state.t += seconds;
    state.noiseMV = hardening ? .012 * (2 * random() - 1) : 0;
    state.opticNoiseMM = hardening ? .006 * (2 * random() - 1) : 0;
    state.probeNoiseOHM = hardening ? .001 * (2 * random() - 1) : 0;
    state.jawNoiseMM = hardening ? .003 * (2 * random() - 1) : 0;
    opticalTarget();
    probeTarget();
    return true;
  }
  function answer(action) {
    active();
    keys(action, ['action', 'W'], 'answer');
    const workJ = number(action.W, -Infinity, Infinity, 'W');
    const correct = Math.abs(workJ - targetWorkJ) <= toleranceJ;
    state.result = {correct, workJ};
    state.phase = correct ? 'success' : 'failed';
    return {...state.result};
  }
  function read() {
    if (destroyed) throw Error('World destroyed');
    return visibleReadings(state);
  }
  return {state, turn, press, pick, move, rotate, release, advance, read, answer,
    destroy() { destroyed = true; }};
}
