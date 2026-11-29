import {common, keys, number} from '../shared/validate.js';
import {G} from './geometry.js';
import {advanceTemperature, rounded, MAX_WAIT_S} from './physics.js';

const TASK = 'cooling-specific-heat';

function boolean(value, name) {
  if (typeof value !== 'boolean') throw Error('Invalid ' + name);
  return value;
}

export function createWorld(config) {
  const seed = common(config, TASK);
  const instrument = keys(
    config.instrument === undefined ? {} : config.instrument,
    ['variant'], 'instrument'
  );
  const variant = instrument.variant === undefined
    ? 'natural' : instrument.variant;
  if (!['natural', 'forced'].includes(variant))
    throw Error('Invalid variant');

  const initial = keys(
    config.initial === undefined ? {} : config.initial,
    ['refC', 'sampleC', 'heater', 'fan'], 'initial'
  );

  // Deterministic local PRNG. No realization of an unknown is exported.
  let bits = seed;
  function random() {
    bits = (bits + 0x6d2b79f5) >>> 0;
    let z = bits;
    z = Math.imul(z ^ (z >>> 15), z | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  }
  const uniform = (lo, hi) => lo + (hi - lo) * random();

  const refMassG = rounded(uniform(122, 128), G.digits.mass);
  const sampleMassG = rounded(uniform(100, 145), G.digits.mass);
  const ambientC = rounded(uniform(18, 26), G.digits.temperature);
  const targetC = uniform(450, 950);
  const naturalH = uniform(18, 24);
  const forcedH = uniform(38, 46);
  const defaultRefC = uniform(82.2, 84.8);
  const defaultSampleC = defaultRefC + uniform(-0.18, 0.18);

  const refC = initial.refC === undefined ? defaultRefC
    : number(initial.refC, 0, G.thermostatC, 'initial.refC');
  const sampleC = initial.sampleC === undefined ? defaultSampleC
    : number(initial.sampleC, 0, G.thermostatC, 'initial.sampleC');
  const heater = initial.heater === undefined ? false
    : boolean(initial.heater, 'initial.heater');
  const fan = initial.fan === undefined ? variant === 'forced'
    : boolean(initial.fan, 'initial.fan');
  if (variant === 'natural' && fan)
    throw Error('Natural variant has no fan');

  const state = {
    phase: 'active', action_index: 0, clicks: [], result: null,
    variant, t: 0, refMassG, sampleMassG, ambientC,
    refC, sampleC, heater, fan, winding: {},
  };

  let destroyed = false;
  function live() {
    if (destroyed) throw Error('World destroyed');
  }
  function active() {
    live();
    if (state.phase !== 'active') throw Error('Session ended');
  }

  function turn(id, turns) {
    active();
    number(turns, -1000000, 1000000, 'turns');
    // This apparatus has switches only; no rotary control is registered.
  }

  function press(id) {
    active();
    if (id === 'heater') state.heater = !state.heater;
    else if (id === 'fan' && variant === 'forced') state.fan = !state.fan;
    // Null, unavailable, and unknown targets are ordinary missed clicks.
  }

  function advance(seconds) {
    active();
    number(seconds, 0, MAX_WAIT_S, 'seconds');
    if (seconds === 0) return;

    const environment = {
      ambientC,
      h: variant === 'forced' && state.fan ? forcedH : naturalH,
      heater: state.heater,
    };
    // Both solutions cover exactly the same elapsed interval.
    const nextRef = advanceTemperature(state.refC, seconds, {
      ...environment, massKg: refMassG / 1000,
      specificHeat: G.referenceHeat,
    });
    const nextSample = advanceTemperature(state.sampleC, seconds, {
      ...environment, massKg: sampleMassG / 1000,
      specificHeat: targetC,
    });
    state.refC = nextRef;
    state.sampleC = nextSample;
    state.t += seconds;
  }

  function read() {
    live();
    return {
      variant,
      t: rounded(state.t, G.digits.time),
      refC: rounded(state.refC, G.digits.temperature),
      sampleC: rounded(state.sampleC, G.digits.temperature),
      ambientC,
      refMassG,
      sampleMassG,
      referenceHeat: G.referenceHeat,
      heater: state.heater,
      fan: state.fan,
    };
  }

  function answer(action) {
    active();
    keys(action, ['action', 'c'], 'answer');
    if (action.action !== undefined && action.action !== 'answer')
      throw Error('Invalid answer action');
    const c = number(action.c, 0, 10000, 'c');
    const success = Math.abs(c - targetC) <= Math.max(10, 0.03 * targetC);
    state.result = {success, submittedC: c};
    state.phase = success ? 'success' : 'failed';
    return {...state.result};
  }

  function destroy() {
    destroyed = true;
  }

  // The shared bench adapter owns action_index and clicks.
  return {state, turn, press, advance, read, answer, destroy};
}
