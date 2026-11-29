import {common, keys, number, integer} from '../shared/validate.js';
import {TASK, seededRandom, CAPACITANCE_MIN_UF, CAPACITANCE_MAX_UF,
  capacitanceToleranceUF, MAX_WAIT_SECONDS, sampleOffsetSeconds} from './physics.js';
import {CC, CC_MODEL, clamp, digitize, selectorContact,
  evaluateSegment, branchCurrents, buttonDepthMm, integrateCurrentSource} from './constant-current-physics.js';
import {METROLOGY, loading, recorderInputs, recorderDigits} from './constant-current-metrology.js';
import {storageChargeUC, voltageFromChargeUC, integrateNonlinear} from './constant-current-nonlinear.js';

export function visibleSample(s, wave) {
  const voltageClip = s.voltageV < wave.voltageMinV ? 'below'
    : s.voltageV > wave.voltageMaxV ? 'above' : null;
  const currentClip = s.currentUA < wave.currentMinUA ? 'below'
    : s.currentUA > wave.currentMaxUA ? 'above' : null;
  const polarizationClip = s.polarizationV === undefined ? null
    : s.polarizationV < wave.voltageMinV ? 'below'
    : s.polarizationV > wave.voltageMaxV ? 'above' : null;
  return {tSeconds: digitize(s.tSeconds, .0001),
    voltageV: voltageClip ? null : s.voltageV,
    polarizationV: polarizationClip ? null : s.polarizationV,
    currentUA: currentClip ? null : s.currentUA,
    voltageClip, currentClip, polarizationClip};
}

export function createConstantCurrentWorld(config) {
  const seed = common(config, TASK);
  keys(config.instrument, ['design'], 'instrument');
  if (config.instrument.design !== 'constant-current') throw Error('Invalid design');
  const initial = config.initial ?? {};
  keys(initial, ['currentUA', 'complianceV', 'selectorPosition', 'voltageV',
    'timebaseIndex', 'voltsIndex', 'leakageOhm', 'hardened', 'probeRange', 'guardGapMm'], 'initial');
  if (initial.hardened !== undefined && typeof initial.hardened !== 'boolean') throw Error('Invalid hardened flag');
  const hardened = initial.hardened === true;
  const setting = (key, lo, hi, fallback) => initial[key] === undefined ? fallback
    : number(initial[key], lo, hi, key);
  const index = (key, list, fallback) => initial[key] === undefined ? fallback
    : integer(initial[key], 0, list.length - 1, key);
  const random = seededRandom(seed);
  const capacitanceUF = CAPACITANCE_MIN_UF +
    (CAPACITANCE_MAX_UF - CAPACITANCE_MIN_UF) * random();
  const residualV = .35 + .6 * random();
  const device = Object.freeze({
    leakageOhm: initial.leakageOhm === undefined ? hardened ? 1200000 : Infinity
      : number(initial.leakageOhm, 50000, 1e10, 'leakageOhm'),
    capacitanceUF, sourceGain: .98 + .04 * random(),
    // A discharge safety component, not a calibrated RC measurement resistor.
    resetOhm: 100000 + 80000 * random(),
    absorptionUF: capacitanceUF * (.25 + .25 * random()),
    storageQuadraticUFperV2: hardened ? capacitanceUF * (.24 + .30 * random()) : 0,
    cubicLeakageAperV3: hardened ? (.02 + .045 * random()) * 1e-6 : 0,
  });
  const affine = {voltageGain: .88 + .24 * random(),
    polarizationGain: .91 + .18 * random(), currentGain: .84 + .32 * random(),
    voltageOffsetV: .08 * (random() - .5), polarizationOffsetV: .06 * (random() - .5),
    currentOffsetUA: .2 * (random() - .5), commonModeUAperV: .14 * (random() - .5),
    clockGain: .88 + .24 * random(), salt: random() * 1000};
  const calibration = Object.freeze({...affine, matrix: Object.freeze([
    Object.freeze([affine.voltageGain, .12 + .16 * random(), .02 + .03 * random()]),
    Object.freeze([-.18 - .12 * random(), affine.polarizationGain, .012 + .025 * random()]),
    Object.freeze([affine.commonModeUAperV, .18 + .22 * random(), affine.currentGain]),
  ])});
  const recorderSections = Array.from({length: 3}, () => Object.freeze({
    r1Ohm: (65000 + 50000 * random()), r2Ohm: (80000 + 60000 * random()),
    c1F: 1e-6, c2F: (.65 + .4 * random()) * 1e-6,
  }));
  const voltageV = setting('voltageV', 0, 12, residualV);
  const currentUA = setting('currentUA', CC.currentMinUA, CC.currentMaxUA, 5);
  const complianceV = setting('complianceV', CC.complianceMinV, CC.complianceMaxV, 5);
  const rangeKnob = i => ({index: i, positionDetents: i});
  const state = {
    task: TASK, phase: 'active', action_index: 0, clicks: [], result: null,
    execution: {actionBudget: config.execution?.actionBudget ?? null},
    instrument: {design: 'constant-current', hardened, model: hardened ? {
      circuit: 'Nonlinear dielectric storage || nonlinear insulation || finite probe || field-dependent surface loss; series Ra-Ca polarization with accessible node P.',
      equation: 'Qmain=C*V+K*V^3/3; C is zero-bias differential capacitance. Iins=g*V+h*V^3. dQmain/dt=Isource-Ireset-Iins-Iprobe-Isurface-(V-P)/Ra; Ca*dP/dt=(V-P)/Ra-P/20 Mohm.',
      acquisition: 'Manually routed and triggered raw V/P/I records; quantized signed cursor readings only.',
      metrology: 'Full affine three-channel feedthrough followed by unbuffered two-section passive RC ladders, offsets, sampling-clock error, bounded input noise and quantization. Independent DC, mixed step, triangle clock and capacitor standards provide raw physical references.',
      geometry: 'Rail-constrained grounded electrode changes ohmic and cubic field-dependent surface conduction. Switchable finite probe R/C conserves the nonlinear dielectric charge during input-capacitor sharing.',
      omissions: 'No ESR, inductive wiring or microsecond current-loop dynamics. Fixed wiring is not draggable.',
    } : {...CC_MODEL}},
    knobs: {
      current: {value: currentUA, positionTurns: currentUA / CC.currentPerTurnUA},
      compliance: {value: complianceV,
        positionTurns: (complianceV - CC.complianceMinV) / CC.compliancePerTurnV},
      mode: {positionDetents: setting('selectorPosition', 0, 2, 1)},
      timebase: rangeKnob(index('timebaseIndex', CC.timebasesSeconds, 3)),
      volts: rangeKnob(index('voltsIndex', CC.voltsPerDiv, 2)),
      cursorA: {index: 100, positionSamples: 100},
      cursorB: {index: 600, positionSamples: 600},
      route: rangeKnob(0),
      probe: rangeKnob(index('probeRange', METROLOGY.probeOhm, 0)),
      fixture: rangeKnob(0),
    },
    guard: {gapMm: setting('guardGapMm', METROLOGY.guardMinMm, METROLOGY.guardMaxMm, 3), held: false},
    buttons: {acquire: {pressedAtSeconds: null}, memory: {pressedAtSeconds: null}},
    physical: {timeSeconds: 0, voltageV, sourceCurrentUA: 0, resetCurrentUA: 0,
      polarizationV: .1 + .2 * random(),
      sourceChargeC: 0, resetChargeC: 0, leakageChargeC: 0,
      inputChargeC: 0, guardChargeC: 0, absorptionChargeC: 0, polarizationInputChargeC: 0,
      chargeBalanceErrorC: 0,
      maxChargeBalanceErrorC: 0, segment: null},
    standard: {voltageV: 0, sourceCurrentUA: 0, sourceChargeC: 0,
      resetChargeC: 0, leakageChargeC: 0, segment: null},
    scope: {captureSerial: 0, capture: null, priorCapture: null, memory: false},
    recorder: {values: null, middle: null},
  };
  let destroyed = false;
  const initialVoltageV = voltageV;
  const disconnectedProbeV = [0, 0];
  const standardDevice = probe => ({capacitanceUF: METROLOGY.standardUF +
    (state.knobs.fixture.index ? METROLOGY.probeUF[probe] : 0),
    resetOhm: device.resetOhm, leakageOhm: 1 / (1 / METROLOGY.standardLeakageOhm +
      (state.knobs.fixture.index ? 1 / METROLOGY.probeOhm[probe] : 0))});
  const selectedTimebase = () => CC.timebasesSeconds[state.knobs.timebase.index];
  const selectedVolts = () => CC.voltsPerDiv[state.knobs.volts.index];
  function live() { if (destroyed) throw Error('World destroyed'); }
  function begin() {
    live();
    if (state.phase !== 'active') return false;
    if ((state.execution.actionBudget != null && state.action_index > state.execution.actionBudget)) {
      state.phase = 'failed'; state.result = {correct: false, reason: 'action_budget'};
      return false;
    }
    return true;
  }
  function end() {
    if (state.phase === 'active' && (state.execution.actionBudget != null && state.action_index >= state.execution.actionBudget)) {
      state.phase = 'failed'; state.result = {correct: false, reason: 'action_budget'};
    }
  }
  function anchor() {
    const p = state.physical;
    p.segment = {
      startTimeSeconds: p.timeSeconds, startVoltageV: p.voltageV,
      contact: state.knobs.fixture.index ? 'hold' : selectorContact(state.knobs.mode.positionDetents),
      programCurrentA: state.knobs.current.value * device.sourceGain * 1e-6,
      complianceV: state.knobs.compliance.value,
      baseSourceChargeC: p.sourceChargeC, baseResetChargeC: p.resetChargeC, baseLeakageChargeC:p.leakageChargeC,
      ...loading(state.knobs.probe.index, state.guard.gapMm),
    };
    if (state.knobs.fixture.index) { p.segment.probeG = 0; p.segment.probeUF = 0; }
    const currents = branchCurrents(p.voltageV, p.segment, device);
    p.sourceCurrentUA = currents.sourceA * 1e6;
    p.resetCurrentUA = currents.resetA * 1e6;
    const s = state.standard;
    s.segment = {...p.segment, startVoltageV: s.voltageV,
      contact: state.knobs.fixture.index ? selectorContact(state.knobs.mode.positionDetents) : 'hold'};
    s.sourceCurrentUA = branchCurrents(s.voltageV, s.segment, standardDevice(state.knobs.probe.index)).sourceA * 1e6;
  }
  anchor();
  state.recorder.values = recorderInputs(state.physical.voltageV, state.physical.polarizationV,
    state.physical.sourceCurrentUA, 0, state.knobs.route.index, calibration);
  state.recorder.middle = [...state.recorder.values];

  function sample(tSeconds, v, iUA, polarizationV, actualTime) {
    if (hardened) return {tSeconds,
      ...recorderDigits(state.recorder.values, actualTime, calibration)};
    return {tSeconds, voltageV: digitize(v, CC.voltageResolutionV),
      currentUA: digitize(iUA, CC.currentResolutionUA)};
  }
  function trigger() {
    const p = state.physical;
    if (state.scope.capture?.status === 'acquiring') state.scope.capture.status = 'interrupted';
    state.scope.priorCapture = state.scope.capture;
    state.scope.memory = false;
    const spanSeconds = CC.columns * selectedTimebase();
    state.scope.capture = {
      id: ++state.scope.captureSerial, status: 'acquiring',
      triggerTimeSeconds: p.timeSeconds, triggerContact: p.segment.contact,
      timebaseSecondsPerDiv: selectedTimebase(), voltsPerDiv: selectedVolts(),
      route: METROLOGY.routes[state.knobs.route.index],
      spanSeconds, voltageMinV: hardened ? -selectedVolts() : 0,
      voltageMaxV: (hardened ? CC.rows - 1 : CC.rows) * selectedVolts(),
      currentMinUA: hardened ? -5 : 0, currentMaxUA: CC.currentFullScaleUA,
      samplePeriodSeconds: spanSeconds / (CC.sampleCount - 1),
      plannedSampleCount: CC.sampleCount, nextSampleIndex: 1, exposedTimeSeconds: 0,
      samples: [sample(0, state.knobs.fixture.index ? state.standard.voltageV : p.voltageV,
        state.knobs.fixture.index ? state.standard.sourceCurrentUA : p.sourceCurrentUA, p.polarizationV, p.timeSeconds)],
    };
  }
  function turn(id, turns) {
    number(turns, -20, 20, 'turns');
    if (!begin()) return false;
    const k = state.knobs[id];
    if (!k) { end(); return false; }
    if (id === 'current' || id === 'compliance') {
      const isCurrent = id === 'current';
      const lo = isCurrent ? CC.currentMinUA : CC.complianceMinV;
      const hi = isCurrent ? CC.currentMaxUA : CC.complianceMaxV;
      const pitch = isCurrent ? CC.currentPerTurnUA : CC.compliancePerTurnV;
      k.value = clamp(k.value + turns * pitch, lo, hi);
      k.positionTurns = (k.value - lo) / pitch;
      anchor();
    } else if (id === 'mode') {
      k.positionDetents = clamp(k.positionDetents + turns * CC.modeDetentsPerTurn, 0, 2);
      anchor();
    } else if (id === 'cursorA' || id === 'cursorB') {
      k.positionSamples = clamp(k.positionSamples + turns * CC.cursorSamplesPerTurn, 0, CC.sampleCount - 1);
      k.index = Math.round(k.positionSamples);
    } else {
      const values = id === 'timebase' ? CC.timebasesSeconds : id === 'volts' ? CC.voltsPerDiv
        : id === 'route' ? METROLOGY.routes : id === 'fixture' ? ['DUT', 'STD'] : METROLOGY.probeOhm;
      const oldIndex = k.index;
      k.positionDetents = clamp(k.positionDetents + turns * CC.rangeDetentsPerTurn, 0, values.length - 1);
      k.index = Math.floor(k.positionDetents + .5);
      if (hardened && id === 'route' && oldIndex !== k.index && state.scope.capture?.status === 'acquiring') {
        state.scope.capture.status = 'interrupted';
      }
      if (hardened && id === 'probe' && oldIndex !== k.index) {
        const p = state.knobs.fixture.index ? state.standard : state.physical, oldV = p.voltageV;
        disconnectedProbeV[oldIndex] = oldV;
        const newC = METROLOGY.probeUF[k.index];
        if (state.knobs.fixture.index) {
          p.voltageV = (METROLOGY.standardUF * oldV + newC * disconnectedProbeV[k.index]) /
            (METROLOGY.standardUF + newC);
        } else {
          p.voltageV = voltageFromChargeUC(storageChargeUC(oldV, device) +
            newC * disconnectedProbeV[k.index], device, newC);
          p.inputChargeC += (storageChargeUC(oldV, device) - storageChargeUC(p.voltageV, device)) * 1e-6;
        }
        anchor();
      }
      if (hardened && id === 'fixture' && oldIndex !== k.index) {
        const load = METROLOGY.probeUF[state.knobs.probe.index];
        const p = state.physical, s = state.standard;
        if (k.index) {
          const old = s.voltageV;
          s.voltageV = (METROLOGY.standardUF * old + load * p.voltageV) /
            (METROLOGY.standardUF + load);
        } else {
          const old = p.voltageV;
          p.voltageV = voltageFromChargeUC(storageChargeUC(old, device) + load * s.voltageV, device, load);
          p.inputChargeC += (storageChargeUC(old, device) - storageChargeUC(p.voltageV, device)) * 1e-6;
        }
        if (state.scope.capture?.status === 'acquiring') state.scope.capture.status = 'interrupted';
        anchor();
      }
    }
    end(); return true;
  }
  function press(id) {
    if (!begin()) return false;
    const button = state.buttons[id];
    if (!button || buttonDepthMm(button.pressedAtSeconds, state.physical.timeSeconds) > .4) {
      end(); return false;
    }
    // A full manual stroke makes the contact. Spring return is time dependent.
    button.pressedAtSeconds = state.physical.timeSeconds;
    if (id === 'acquire') trigger();
    else if (state.scope.priorCapture) state.scope.memory = !state.scope.memory;
    end(); return true;
  }
  function advance(seconds) {
    number(seconds, 0, MAX_WAIT_SECONDS, 'seconds');
    if (!begin()) return false;
    const p = state.physical, at = p.timeSeconds + seconds;
    const wave = state.scope.capture;
    if (wave?.status === 'acquiring') {
      while (wave.nextSampleIndex < wave.plannedSampleCount) {
        const offset = sampleOffsetSeconds(wave.spanSeconds, wave.nextSampleIndex, wave.plannedSampleCount);
        const when = wave.triggerTimeSeconds + offset / (hardened ? calibration.clockGain : 1);
        if (when > at) break;
        if (hardened) propagate(when);
        const value = hardened ? {voltageV: state.knobs.fixture.index ? state.standard.voltageV : p.voltageV,
          sourceA: (state.knobs.fixture.index ? state.standard.sourceCurrentUA : p.sourceCurrentUA) * 1e-6}
          : evaluateSegment(p.segment, when, device);
        wave.samples.push(sample(offset, value.voltageV, value.sourceA * 1e6, p.polarizationV, when));
        wave.nextSampleIndex++;
      }
      wave.exposedTimeSeconds = Math.min(wave.spanSeconds,
        (at - wave.triggerTimeSeconds) * (hardened ? calibration.clockGain : 1));
      if (wave.nextSampleIndex === wave.plannedSampleCount) {
        wave.status = 'held'; wave.exposedTimeSeconds = wave.spanSeconds;
      }
    }
    if (hardened) {
      propagate(at); end(); return true;
    }
    const value = evaluateSegment(p.segment, at, device);
    p.voltageV = value.voltageV;
    p.sourceCurrentUA = value.sourceA * 1e6;
    p.resetCurrentUA = value.resetA * 1e6;
    p.sourceChargeC = p.segment.baseSourceChargeC + value.sourceChargeC;
    p.resetChargeC = p.segment.baseResetChargeC + value.resetChargeC;
    p.leakageChargeC = p.segment.baseLeakageChargeC + value.leakageChargeC;
    p.chargeBalanceErrorC = p.sourceChargeC - p.resetChargeC - p.leakageChargeC -
      capacitanceUF * 1e-6 * (p.voltageV - initialVoltageV);
    p.maxChargeBalanceErrorC = Math.max(p.maxChargeBalanceErrorC, Math.abs(p.chargeBalanceErrorC));
    p.timeSeconds = at;
    end(); return true;
  }

  function propagate(at) {
    const p = state.physical;
    const s = state.standard;
    const startTime = p.timeSeconds, standardStart = s.voltageV;
    const stdDevice = standardDevice(state.knobs.probe.index);
    const standard = integrateCurrentSource(standardStart, at - startTime, s.segment, stdDevice);
    const input = (V, P, I, time) => {
      if (state.knobs.fixture.index && state.knobs.route.index === 0) {
        const value = integrateCurrentSource(standardStart, time - startTime, s.segment, stdDevice);
        V = value.voltageV; I = value.sourceA * 1e6;
      }
      return recorderInputs(V, P, I, time, state.knobs.route.index, calibration);
    };
    const value = integrateNonlinear(p.voltageV, p.polarizationV, at - startTime, p.segment, device,
      {values: state.recorder.values, middle: state.recorder.middle,
        sections: recorderSections, startTime, input});
    state.recorder.values = value.recorderValues;
    state.recorder.middle = value.recorderMiddle;
    s.voltageV = standard.voltageV; s.sourceCurrentUA = standard.sourceA * 1e6;
    for (const key of ['sourceChargeC', 'resetChargeC', 'leakageChargeC']) s[key] += standard[key];
    for (const key of ['sourceChargeC', 'resetChargeC', 'leakageChargeC', 'inputChargeC',
      'guardChargeC', 'absorptionChargeC', 'polarizationInputChargeC']) p[key] += value[key];
    p.voltageV = value.voltageV; p.polarizationV = value.polarizationV;
    p.sourceCurrentUA = value.sourceA * 1e6; p.resetCurrentUA = value.resetA * 1e6;
    p.timeSeconds = at;
    p.chargeBalanceErrorC = p.sourceChargeC - p.resetChargeC - p.leakageChargeC -
      p.inputChargeC - p.guardChargeC - p.absorptionChargeC -
      (storageChargeUC(p.voltageV, device) - storageChargeUC(initialVoltageV, device)) * 1e-6;
    p.maxChargeBalanceErrorC = Math.max(p.maxChargeBalanceErrorC, Math.abs(p.chargeBalanceErrorC));
  }

  // Only front-panel digits, record metadata and manually selected cursors.
  // The drawing buffer is not a sample-list export.
  function read() {
    live();
    const p = state.physical, contact = selectorContact(state.knobs.mode.positionDetents);
    const active = state.knobs.fixture.index ? state.standard : p;
    const wave = state.scope.memory ? state.scope.priorCapture : state.scope.capture;
    const signals = hardened ? recorderDigits(state.recorder.values, p.timeSeconds, calibration)
      : {voltageV: digitize(p.voltageV, CC.voltageResolutionV),
        currentUA: digitize(p.sourceCurrentUA, CC.currentResolutionUA)};
    const panel = {
      currentSetUA: digitize(state.knobs.current.value, .001),
      complianceV: digitize(state.knobs.compliance.value, .001),
      selectorPosition: state.knobs.mode.positionDetents, contact,
      regulation: contact !== 'charge' ? contact.toUpperCase()
        : active.voltageV > active.segment.complianceV ? 'BLOCKED'
        : active.sourceCurrentUA < active.segment.programCurrentA * 1e6 * (1 - 1e-8) ? 'V-LIMIT' : 'CC',
      ...signals, memory: state.scope.memory, hardened,
      route: METROLOGY.routes[state.knobs.route.index], routeIndex: state.knobs.route.index,
      probeRange: state.knobs.probe.index,
      fixtureIndex: state.knobs.fixture.index,
      selectedTimebaseSeconds: selectedTimebase(), selectedVoltsPerDiv: selectedVolts(),
      cursorAIndex: state.knobs.cursorA.index, cursorBIndex: state.knobs.cursorB.index,
    };
    if (!wave) return {panel, chart: null, cursors: {A: null, B: null}};
    const chart = {
      id: wave.id, status: wave.status, triggerContact: wave.triggerContact,
      timebaseSecondsPerDiv: wave.timebaseSecondsPerDiv, voltsPerDiv: wave.voltsPerDiv,
      spanSeconds: wave.spanSeconds, voltageMinV: wave.voltageMinV, voltageMaxV: wave.voltageMaxV,
      currentMinUA: wave.currentMinUA, currentMaxUA: wave.currentMaxUA,
      samplePeriodSeconds: wave.samplePeriodSeconds, exposedTimeSeconds: wave.exposedTimeSeconds,
      route: wave.route,
    };
    const cursor = id => {
      const index = state.knobs[id].index;
      return wave.samples[index] ? {index, ...visibleSample(wave.samples[index], wave)} : null;
    };
    return {panel, chart, cursors: {A: cursor('cursorA'), B: cursor('cursorB')}};
  }
  function answer(action) {
    keys(action, ['action', 'C'], 'answer');
    if (action.action !== undefined && action.action !== 'answer') throw Error('Invalid answer action');
    const submitted = number(action.C, 0, 1e6, 'C');
    if (!begin()) return false;
    const correct = Math.abs(submitted - capacitanceUF) <= capacitanceToleranceUF(capacitanceUF);
    state.phase = correct ? 'success' : 'failed';
    state.result = {correct, submitted: {C: submitted}};
    return correct;
  }
  return {state, turn, press, advance, read, answer,
    pick(id) { state.guard.held = hardened && id === 'guard'; },
    move(delta) {
      if (!begin()) return false;
      if (state.guard.held) {
        state.guard.gapMm = clamp(state.guard.gapMm + delta[0], METROLOGY.guardMinMm, METROLOGY.guardMaxMm);
        anchor();
      }
      end(); return state.guard.held;
    },
    release() { state.guard.held = false; },
    destroy() { destroyed = true; }};
}
