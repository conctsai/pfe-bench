import {common, keys, number} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp, featureMarks} from './physics.js';

const TASK = 'telescope-magnification';

function generator(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 15), z | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

export function createWorld(config) {
  const seed = common(config, TASK);
  const instrument = keys(
    config.instrument === undefined ? {} : config.instrument,
    ['variant'], 'instrument'
  );
  const variant = instrument.variant === undefined
    ? (seed % 2 ? 'kepler' : 'galileo')
    : instrument.variant;
  if (!['kepler', 'galileo'].includes(variant)) throw Error('Invalid variant');

  const initial = keys(
    config.initial === undefined ? {} : config.initial,
    ['lengthMM', 'apertureMM', 'power'], 'initial'
  );
  const lengthMM = initial.lengthMM === undefined ? 122 :
    number(initial.lengthMM, G.lengthMin, G.lengthMax, 'lengthMM');
  const apertureMM = initial.apertureMM === undefined ? 22 :
    number(initial.apertureMM, G.apertureMin, G.apertureMax, 'apertureMM');
  const power = initial.power === undefined ? true : initial.power;
  if (typeof power !== 'boolean') throw Error('Invalid power');

  // Physical unknowns are retained exclusively in this world's closure.
  const random = generator(seed);
  const fo = 140 + 55 * random();
  const fe = (variant === 'kepler' ? 1 : -1) * (32 + 18 * random());
  let destroyed = false;

  const state = {
    phase: 'active',
    action_index: 0,
    clicks: [],
    result: null,
    variant,
    t: 0,
    lengthMM,
    apertureMM,
    power,
    marks: [],
    winding: {
      tube: (lengthMM - G.lengthMin) / G.lengthPitch,
      iris: (apertureMM - G.apertureMin) / G.aperturePitch
    }
  };

  function alive() {
    if (destroyed) throw Error('World destroyed');
  }
  function active() {
    alive();
    if (state.phase !== 'active') throw Error('Session ended');
  }
  function refresh() {
    state.marks = featureMarks({
      fo, fe,
      lengthMM: state.lengthMM,
      apertureMM: state.apertureMM,
      power: state.power
    });
  }

  function turn(id, turns) {
    active();
    number(turns, -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, 'turns');
    // Misses and non-turnable controls do not alter the apparatus.
    if (id === 'tube') {
      state.lengthMM = clamp(
        state.lengthMM + turns * G.lengthPitch, G.lengthMin, G.lengthMax
      );
      state.winding.tube = (state.lengthMM - G.lengthMin) / G.lengthPitch;
    } else if (id === 'iris') {
      state.apertureMM = clamp(
        state.apertureMM + turns * G.aperturePitch,
        G.apertureMin, G.apertureMax
      );
      state.winding.iris =
        (state.apertureMM - G.apertureMin) / G.aperturePitch;
    } else return;
    refresh();
  }

  function press(id) {
    active();
    if (id !== 'power') return;
    state.power = !state.power;
    refresh();
  }

  function advance(seconds) {
    active();
    number(seconds, 0, Number.MAX_SAFE_INTEGER - state.t, 'seconds');
    state.t += seconds;
    // Static geometric optics: waits change time, not focus or illumination.
  }

  function read() {
    alive();
    return structuredClone(state);
  }

  function answer(action) {
    active();
    keys(action, ['action', 'M'], 'answer');
    if (action.action !== undefined && action.action !== 'answer')
      throw Error('Invalid answer action');
    const M = number(action.M, 0, Number.MAX_VALUE, 'M');
    const actual = Math.abs(fo / fe);
    const correct = Math.abs(M - actual) <= Math.max(0.12, 0.04 * actual);
    state.result = {correct, submitted: {M}};
    state.phase = correct ? 'success' : 'failed';
    return structuredClone(state.result);
  }

  refresh();
  return {
    state, turn, press, advance, read, answer,
    destroy() { destroyed = true; }
  };
}
