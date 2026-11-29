import {common, keys, number} from '../shared/validate.js';
import {G, scaleIndication} from './geometry.js';
import {clamp, createCoupledOscillator, opticalVoltages, quantize} from './physics.js';

function choice(value, allowed, name) {
  if (!allowed.includes(value)) throw Error('Invalid ' + name);
  return value;
}

export function createWorld(config) {
  const seed = common(config, 'kater-pendulum');
  const instrument = keys(config.instrument ?? {},
    ['variant', 'supportTorque', 'supportTorqueB'], 'instrument');
  const initial = keys(config.initial ?? {}, ['pivot', 'massMM', 'amplitudeDeg'], 'initial');
  let randomState = seed >>> 0;
  function random() {
    randomState = (randomState + 0x6d2b79f5) >>> 0;
    let z = randomState;
    z = Math.imul(z ^ (z >>> 15), z | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  }
  // Preserve the original target distribution and seed stream prefix.
  const g = 6.7 + 5.9 * random();
  const defaultMass = 400 + Math.round(12 * (random() - 0.5));
  const support = {
    A: number(instrument.supportTorque ?? 0, 0, 1.2, 'supportTorque'),
    B: number(instrument.supportTorqueB ?? instrument.supportTorque ?? 0, 0, 1.2, 'supportTorqueB')
  };
  const optical = {
    offsetV: 2.4 + 0.2 * random(),
    gainV: 1.8 + 0.2 * random(),
    alignmentMM: 1.0 + 1.0 * random()
  };
  const clockGain = 0.975 + 0.05 * random();
  const state = {
    phase: 'active', action_index: 0, clicks: [], result: null, t: 0,
    variant: choice(instrument.variant ?? (seed % 2 ? 'gate' : 'counter'), ['gate', 'counter'], 'variant'),
    pivot: choice(initial.pivot ?? 'A', ['A', 'B'], 'initial pivot'),
    massMM: number(initial.massMM ?? defaultMass, G.massMin, G.massMax, 'initial massMM'),
    amplitudeDeg: number(initial.amplitudeDeg ?? G.amplitudeDeg, 2, 16, 'amplitudeDeg'),
    temperatureC: quantize(31 + 8 * random(), 0.1),
    inclinationDeg: quantize(9 + 5 * random(), 0.01),
    scaleCalibration: {zero: -2 + 4 * random(), gain: 0.992 + 0.016 * random(), curvature: 0.8 + 0.6 * random()},
    running: false, angleDeg: 0, rotorAngleDeg: 0, rotorAmplitudeDeg: 8, winding: {mass: 0},
    referenceDeg: 0, gaugeDocked: true, jawSpanMM: 680,
    screwMM: 0,
    scope: {source: 'PEN', sweepS: 2.5, cursorS: 1, capturing: false, count: 0, version: 0}
  };
  state.screwMM = state.massMM;
  const cubic = {A: 0.12 + 0.18 * random(), B: 0.12 + 0.18 * random()};
  const viscous = {A: 0.003 + 0.002 * random(), B: 0.003 + 0.002 * random()};
  const drag = 0.003 + 0.003 * random();
  let motion = null, destroyed = false, clockCompensation = 0;
  let capture = null, buffer = [];
  let filtered = opticalVoltages(0, 0, optical, 'PEN');

  function active() {
    if (destroyed) throw Error('World destroyed');
    return state.phase === 'active';
  }
  function catchPendulum() {
    motion = null;
    state.running = false;
    state.angleDeg = 0;
    state.rotorAngleDeg = 0;
  }
  function turn(id, turns) {
    number(turns, -Infinity, Infinity, 'turns');
    if (!active()) return;
    if (id === 'cursor') {
      state.scope.cursorS = quantize(clamp(state.scope.cursorS + 0.5 * turns, 0,
        capture?.sweepS ?? state.scope.sweepS), G.sampleResolutionS);
      return;
    }
    if (id === 'sweep' && !state.scope.capturing) {
      state.scope.sweepS = quantize(clamp(state.scope.sweepS + turns, 0.5, 5), 0.1);
      return;
    }
    if (state.running || state.scope.capturing) return;
    if (id === 'edge') state.referenceDeg = quantize(clamp(state.referenceDeg + 4 * turns, -4, 4), 0.1);
    if (id === 'span' && state.gaugeDocked) {
      const separation = G.edgeMM * (1 + G.expansionPerK * (state.temperatureC - 20));
      state.jawSpanMM = clamp(state.jawSpanMM + 2 * turns, 670, separation);
    }
    if (id === 'amplitude') state.amplitudeDeg = quantize(clamp(state.amplitudeDeg + 4 * turns, 2, 16), 0.01);
    if (id === 'rotorAmplitude') state.rotorAmplitudeDeg = quantize(clamp(state.rotorAmplitudeDeg + 4 * turns, 2, 16), 0.01);
    if (id === 'level') state.inclinationDeg = quantize(clamp(state.inclinationDeg + 2 * turns, 0, 18), 0.01);
    if (id !== 'mass') return;
    const nextScrew = clamp(state.screwMM + clamp(turns, -20, 20) * G.massPitch,
      G.massMin - G.backlashMM / 2, G.massMax + G.backlashMM / 2);
    state.winding.mass += (nextScrew - state.screwMM) / G.massPitch;
    state.screwMM = nextScrew;
    state.massMM = clamp(state.massMM,
      Math.max(G.massMin, nextScrew - G.backlashMM / 2),
      Math.min(G.massMax, nextScrew + G.backlashMM / 2));
  }
  function press(id) {
    if (!active()) return;
    if (id === 'gauge' && !state.running && !state.scope.capturing) {
      state.gaugeDocked = !state.gaugeDocked;
    } else if (id === 'source' && !state.scope.capturing) {
      const sources = ['PEN', 'ZERO', 'REF'];
      state.scope.source = sources[(sources.indexOf(state.scope.source) + 1) % sources.length];
    } else if (id === 'capture') {
      if (state.scope.capturing) {
        state.scope.capturing = false;
      } else {
        capture = {source: state.scope.source, sweepS: state.scope.sweepS, startS: state.t};
        buffer = [];
        state.scope.count = 0;
        state.scope.version++;
        state.scope.cursorS = Math.min(state.scope.cursorS, capture.sweepS);
        state.scope.capturing = true;
        filtered = opticalVoltages(state.angleDeg, state.t, optical, capture.source, state.rotorAngleDeg, state.referenceDeg);
        sampleCapture();
      }
    } else if (id === 'pivot' && !state.running && !state.scope.capturing && !state.gaugeDocked) {
      state.pivot = state.pivot === 'A' ? 'B' : 'A';
    } else if (id === 'run') {
      if (state.running) catchPendulum();
      else if (!state.gaugeDocked) {
        motion = createCoupledOscillator({
          g, massMM: state.massMM, pivot: state.pivot, amplitudeDeg: state.amplitudeDeg,
          rotorAmplitudeDeg: state.rotorAmplitudeDeg,
          supportTorque: support[state.pivot], cubicTorque: cubic[state.pivot],
          viscousTorque: viscous[state.pivot], dragTorque: drag,
          inclinationDeg: state.inclinationDeg, temperatureC: state.temperatureC
        });
        state.running = true;
        state.angleDeg = state.amplitudeDeg;
        state.rotorAngleDeg = state.rotorAmplitudeDeg;
      }
    }
  }
  function moveMotion(seconds) {
    if (motion) {
      const s = motion.advance(seconds);
      state.angleDeg = s.angleDeg; state.rotorAngleDeg = s.rotorAngleDeg;
    }
  }
  function sampleCapture() {
    const clockS = buffer.length * G.sampleResolutionS;
    const raw = opticalVoltages(state.angleDeg, capture.startS + clockS / clockGain, optical, capture.source, state.rotorAngleDeg, state.referenceDeg);
    const alpha = 1 - Math.exp(-G.sampleResolutionS / clockGain / 0.006);
    filtered = filtered.map((v, i) => v + alpha * (raw[i] - v));
    buffer.push(filtered.map(v => quantize(clamp(v, 0, 5), G.voltageResolutionV)));
    state.scope.count = buffer.length;
    state.scope.version++;
    if (clockS >= capture.sweepS - 1e-9) state.scope.capturing = false;
  }
  function advance(seconds) {
    number(seconds, 0, Infinity, 'seconds');
    if (!active() || seconds === 0) return;
    const increment = seconds - clockCompensation;
    const endS = state.t + increment;
    clockCompensation = (endS - state.t) - increment;
    number(endS, 0, Number.MAX_SAFE_INTEGER, 'model time');
    while (state.scope.capturing) {
      const nextS = capture.startS + buffer.length * G.sampleResolutionS / clockGain;
      if (nextS > endS + 1e-10) break;
      moveMotion(Math.max(0, nextS - state.t));
      state.t = nextS;
      sampleCapture();
    }
    moveMotion(Math.max(0, endS - state.t));
    state.t = endS;
  }
  function read(timeS) {
    // The renderer uses this scalar accessor, never a sample-list export.
    if (timeS !== undefined) {
      const index = Math.round(timeS / G.sampleResolutionS);
      return buffer[index] ?? null;
    }
    const s = state.scope;
    const v = buffer[Math.round(s.cursorS / G.sampleResolutionS)] ?? [null, null];
    return {
      pivot: state.pivot,
      rulerMM: quantize(scaleIndication(state.massMM, state.scaleCalibration), 0.5),
      inclinationDeg: quantize(state.inclinationDeg, 0.1),
      amplitudeDeg: quantize(state.amplitudeDeg, 0.01),
      rotorAmplitudeDeg: state.rotorAmplitudeDeg,
      referenceDeg: state.referenceDeg,
      jawSpanMM: quantize(state.jawSpanMM, 0.1),
      cursorS: s.cursorS, ch1V: v[0], ch2V: v[1],
      sweepS: capture?.sweepS ?? s.sweepS,
      source: capture?.source ?? s.source
    };
  }
  function answer(action) {
    if (!active()) return state.result;
    keys(action, ['action', 'g'], 'answer');
    if (action.action !== undefined && action.action !== 'answer') throw Error('Invalid answer action');
    const submitted = number(action.g, 0, Infinity, 'g');
    const success = Math.abs(submitted - g) <= Math.max(0.09, 0.013 * g);
    catchPendulum();
    state.scope.capturing = false;
    state.result = {success, submitted: {g: submitted}};
    state.phase = success ? 'success' : 'failed';
    return state.result;
  }
  function destroy() { motion = null; buffer = []; destroyed = true; }
  return {state, turn, press, advance, read, answer, destroy};
}
