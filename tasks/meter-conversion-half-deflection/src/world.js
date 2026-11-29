import {common, keys, number} from '../shared/validate.js';
import {G} from './geometry.js';
import {
  clamp, quantize, randomSource, resistorLimits, circuit,
  respond, conversionResistance, within
} from './physics.js';

const TASK = 'meter-conversion';
const MAX = Number.MAX_VALUE;

export function createWorld(config) {
  const seed = common(config, TASK);
  const instrument = keys(
    config.instrument === undefined ? {} : config.instrument,
    ['variant'], 'instrument'
  );
  const variant = instrument.variant === undefined
    ? (seed % 2 ? 'voltmeter' : 'ammeter')
    : instrument.variant;
  if (!['voltmeter', 'ammeter'].includes(variant)) {
    throw Error('Invalid variant');
  }

  const limits = resistorLimits(variant);
  const initial = keys(
    config.initial === undefined ? {} : config.initial,
    ['setV', 'power', 'route', 'resistanceOhm'], 'initial'
  );
  const setV = number(initial.setV === undefined ? 0 : initial.setV,
    0, G.sourceMax, 'initial.setV');
  const resistanceOhm = number(
    initial.resistanceOhm === undefined ? 0 : initial.resistanceOhm,
    0, limits.max, 'initial.resistanceOhm'
  );
  const power = initial.power === undefined ? false : initial.power;
  const route = initial.route === undefined ? 'direct' : initial.route;
  if (typeof power !== 'boolean') throw Error('Invalid initial.power');
  if (!['direct', 'converted'].includes(route)) throw Error('Invalid initial.route');

  // Physical unknowns and the grading target never enter state/read/result.
  const random = randomSource(seed);
  const Rg = Math.round((150 + 700 * random()) * 10) / 10;
  const IgUA = Math.round((50 + 150 * random()) * 10) / 10;
  const requiredRx = conversionResistance(variant, Rg, IgUA);
  let coilUA = 0;
  let destroyed = false;

  const state = {
    phase: 'active', action_index: 0, clicks: [], result: null,
    variant, t: 0, power, route, setV, sourceV: 0,
    resistanceOhm, terminalV: 0, currentUA: 0, fraction: 0,
    winding: {
      voltage: setV / G.voltagePitch,
      resistance: resistanceOhm / limits.pitch
    }
  };

  function live() {
    if (destroyed) throw Error('World destroyed');
  }
  function active() {
    live();
    if (state.phase !== 'active') throw Error('Session ended');
  }

  // Resistive electrical nodes respond instantaneously. No action advances
  // mechanical time; only advance() changes the needle fraction.
  function electrical() {
    state.sourceV = state.power ? state.setV : 0;
    const solved = circuit(
      variant, state.route, state.sourceV, state.resistanceOhm, Rg
    );
    state.terminalV = solved.terminalV;
    state.currentUA = solved.currentUA;
    coilUA = solved.coilUA;
  }
  electrical();

  function turn(id, turns) {
    active();
    if (id !== 'voltage' && id !== 'resistance') return false;
    number(turns, -MAX, MAX, 'turns');
    if (id === 'voltage') {
      state.setV = clamp(state.setV + turns * G.voltagePitch, 0, G.sourceMax);
      state.winding.voltage = state.setV / G.voltagePitch;
    } else {
      state.resistanceOhm = clamp(
        state.resistanceOhm + turns * limits.pitch, 0, limits.max
      );
      state.winding.resistance = state.resistanceOhm / limits.pitch;
    }
    electrical();
    return true;
  }

  function press(id) {
    active();
    if (id === 'power') state.power = !state.power;
    else if (id === 'route') {
      state.route = state.route === 'direct' ? 'converted' : 'direct';
    } else return false;
    electrical();
    return true;
  }

  function advance(seconds) {
    active();
    number(seconds, 0, MAX, 'seconds');
    const nextTime = number(state.t + seconds, 0, MAX, 'elapsed time');
    state.fraction = respond(state.fraction, coilUA / IgUA, seconds);
    state.t = nextTime;
  }

  // Native observations only: no equilibrium pointer, coil parameters,
  // inferred answers, or target resistor. State retains unrounded node values.
  function read() {
    live();
    return {
      variant, t: state.t, power: state.power, route: state.route,
      setV: state.setV, resistanceOhm: state.resistanceOhm,
      sourceV: quantize(state.sourceV, G.sourceStepV),
      terminalV: quantize(state.terminalV, G.terminalStepV),
      currentUA: quantize(state.currentUA, G.currentStepUA),
      fraction: state.fraction
    };
  }

  function answer(action) {
    active();
    keys(action, ['action', 'Rg', 'Ig', 'Rx'], 'answer');
    if (action.action !== undefined && action.action !== 'answer') {
      throw Error('Invalid answer action');
    }
    const submitted = {
      Rg: number(action.Rg, 0, MAX, 'Rg (ohm)'),
      Ig: number(action.Ig, 0, MAX, 'Ig (microamp)'),
      Rx: number(action.Rx, 0, MAX, 'Rx (ohm)')
    };
    // Physical tolerances: Rg max(7 ohm,4%), Ig max(2 microamp,4%),
    // Rx max(1 ohm,5%), applied independently to answer and installed resistor.
    const checks = {
      Rg: within(submitted.Rg, Rg, 7, 0.04),
      Ig: within(submitted.Ig, IgUA, 2, 0.04),
      Rx: within(submitted.Rx, requiredRx, 1, 0.05),
      route: state.route === 'converted',
      resistance: within(state.resistanceOhm, requiredRx, 1, 0.05)
    };
    const success = Object.values(checks).every(Boolean);
    state.result = {success, submitted, checks};
    state.phase = success ? 'success' : 'failed';
    return structuredClone(state.result);
  }

  return {
    state, turn, press, advance, read, answer,
    destroy() { destroyed = true; coilUA = 0; }
  };
}
