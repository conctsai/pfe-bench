import {common, keys, number} from '../shared/validate.js';
import {G} from './geometry.js';
import {
  clamp, relaxedKV, phosphorProfile, displayKV, displayCursorMM
} from './physics.js';

const TASK_ID = 'electron-diffraction';
const MAX = Number.MAX_VALUE;

export function createWorld(config) {
  const seed = common(config, TASK_ID);
  const instrument = keys(
    config.instrument === undefined ? {} : config.instrument,
    ['variant'], 'instrument'
  );
  const variant = instrument.variant === undefined
    ? 'grid' : instrument.variant;
  if (!['grid', 'cursor'].includes(variant)) throw Error('Invalid variant');

  const initial = keys(
    config.initial === undefined ? {} : config.initial,
    ['targetKV', 'focus', 'cursorY', 'power'], 'initial'
  );
  const initialNumber = (key, fallback, lo, hi) => number(
    initial[key] === undefined ? fallback : initial[key],
    lo, hi, 'initial.' + key
  );
  const targetKV = initialNumber(
    'targetKV', variant === 'grid' ? 3.8 : 4.4, G.kVMin, G.kVMax
  );
  const focus = initialNumber('focus', .6, G.focusMin, G.focusMax);
  const cursorY = initialNumber(
    'cursorY', 0, -G.screenRadius, G.screenRadius
  );
  const power = initial.power === undefined ? true : initial.power;
  if (typeof power !== 'boolean') throw Error('Invalid initial.power');

  // Reproducible sample preparation; neither spacing enters public state,
  // readouts, result diagnostics, nor renderer configuration.
  let randomState = seed >>> 0;
  function random() {
    randomState = (randomState + 0x6D2B79F5) >>> 0;
    let x = randomState;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  }
  const d1 = .182 + .064 * random();
  const d2 = .105 + .043 * random();
  // A ground-referred meter zero is independent of the accelerating potential.
  // The zero remains observable with the gun supply disabled.
  const meterZeroKV = .48 + .26 * random();

  const state = {
    phase: 'active',
    action_index: 0,
    clicks: [],
    result: null,
    variant,
    t: 0,
    targetKV,
    kV: power ? targetKV : 0,
    focus,
    cursorY,
    power,
    profile: [],
    winding: {
      voltage: (targetKV - G.kVMin) / G.kVPitch,
      focus: focus / G.focusPitch,
      cursor: cursorY / G.cursorPitch
    }
  };
  let destroyed = false;

  const controls = {
    voltage: ['targetKV', G.kVMin, G.kVMax, G.kVPitch, G.kVMin],
    focus: ['focus', G.focusMin, G.focusMax, G.focusPitch, 0],
    cursor: ['cursorY', -G.screenRadius, G.screenRadius, G.cursorPitch, 0]
  };

  function alive() {
    if (destroyed) throw Error('World destroyed');
  }
  function active() {
    alive();
    if (state.phase !== 'active') throw Error('Session ended');
  }
  function refresh() {
    state.profile = phosphorProfile(
      state.kV, state.focus, state.power, d1, d2
    );
  }

  function turn(id, turns) {
    active();
    number(turns, -MAX, MAX, 'turns');
    if (!Object.prototype.hasOwnProperty.call(controls, id)) return false;
    const [field, lo, hi, pitch, origin] = controls[id];

    // Clip in turns before multiplication, including enormous finite inputs.
    // Windings record actual travel, not requested travel beyond hard stops.
    const travel = clamp(
      turns, (lo - state[field]) / pitch, (hi - state[field]) / pitch
    );
    state[field] = clamp(state[field] + travel * pitch, lo, hi);
    state.winding[id] = (state[field] - origin) / pitch;
    refresh();
    return true;
  }

  function press(id) {
    active();
    if (id !== 'power') return false;
    state.power = !state.power;
    // Switching does not advance time or instantaneously change actual HV.
    refresh();
    return true;
  }

  function advance(seconds) {
    active();
    number(seconds, 0, MAX, 'seconds');
    const nextTime = number(state.t + seconds, 0, MAX, 'time');
    if (seconds > 0 && nextTime <= state.t) {
      throw Error('Wait is below clock precision');
    }
    state.kV = relaxedKV(
      state.kV, state.power ? state.targetKV : 0, seconds
    );
    state.t = nextTime;
    refresh();
    return true;
  }

  function read() {
    alive();
    // Native meter precision and optical samples only: no fitted peaks,
    // automatic radius, wavelength, spacing, or inverse calculation.
    return {
      variant: state.variant,
      power: state.power,
      kV: displayKV(state.kV + meterZeroKV),
      cursorY: displayCursorMM(state.cursorY),
      profile: state.profile.slice()
    };
  }

  function answer(action) {
    active();
    keys(action, ['action', 'd1', 'd2'], 'answer');
    if (action.action !== undefined && action.action !== 'answer') {
      throw Error('Invalid answer action');
    }
    const submitted = {
      d1: number(action.d1, -MAX, MAX, 'd1'),
      d2: number(action.d2, -MAX, MAX, 'd2')
    };
    const within = (value, truth) =>
      Math.abs(value - truth) <= Math.max(.003, .025 * truth);
    const success =
      within(submitted.d1, d1) && within(submitted.d2, d2);

    state.result = {
      success,
      submitted,
      tolerance: {absolute_nm: .003, relative: .025, combine: 'max'}
    };
    state.phase = success ? 'success' : 'failed';
    return structuredClone(state.result);
  }

  function destroy() {
    destroyed = true;
  }

  refresh();
  // action_index and clicks belong to createBenchTask, not these methods.
  return {state, turn, press, advance, read, answer, destroy};
}
