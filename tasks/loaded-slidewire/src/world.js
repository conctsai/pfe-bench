import { G } from './geometry.js';
import { common, keys, number } from '../shared/validate.js';

const record = (value, allowed, name) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError(name);
  keys(value, allowed, name);
  return value;
};
const finite = (value, name) => {
  number(value, -Number.MAX_VALUE, Number.MAX_VALUE, name);
  return value;
};

// B43 / loaded-slidewire. Geometry, FRONT and real-mesh picking belong to the renderer.
export function createWorld(config = {}) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) throw new TypeError('config');
  const seed = common(config, 'loaded-slidewire');
  const instrument = record(config.instrument === undefined ? {} : config.instrument, ['variant'], 'instrument');
  const initial = record(config.initial === undefined ? {} : config.initial,
    ['position', 'loaded', 'contactResistanceOhm'], 'initial');
  const variant = instrument.variant === undefined ? 'board' : instrument.variant;
  if (!['board', 'enclosed'].includes(variant)) throw new RangeError('instrument.variant');
  const position = initial.position === undefined ? G.length / 2 : finite(initial.position, 'initial.position');
  if (position < G.min || position > G.max) throw new RangeError('initial.position');
  const loaded = initial.loaded === undefined ? false : initial.loaded;
  if (typeof loaded !== 'boolean') throw new TypeError('initial.loaded');
  // Teaching range for a dry resistive brush/film at a few mA: 0–400 Ω.
  // The limiting ideal contact (omitted field) is exactly the legacy circuit.
  // Keep this session-constant nuisance in the closure, not in state/read/status.
  const Rc = initial.contactResistanceOhm === undefined ? 0 :
    number(initial.contactResistanceOhm, 0, 400, 'initial.contactResistanceOhm');
  // common validates the seed, top-level keys and execution budget.
  let h = ((seed >>> 0) + 0x6d2b79f5) | 0;
  h = Math.imul(h ^ (h >>> 15), h | 1);
  h ^= h + Math.imul(h ^ (h >>> 7), h | 61);
  const R = 600 + 1400 * (((h ^ (h >>> 14)) >>> 0) / 4294967296);
  // bench-task owns action_index and the click log; world owns the circuit.
  const s = { variant, position, loaded, voltage: 0, t: 0, phase: 'active',
    action_index: 0, clicks: [], result: null };
  let dead = false;
  const guard = (active = false) => {
    if (dead || (active && s.phase !== 'active')) throw new Error('Experiment unavailable');
  };
  // X rail, left grounded, -Y toward the user, Z up.
  // Mesh contact X is G.left + position; the sensor uses that same continuous contact.
  const update = () => {
    const f = s.position / G.length, v0 = G.volts * f;
    // Shorting the ideal source puts the two wire sections in parallel.
    // The brush is between that ideal tap and W: BOTH meter and load are on W.
    // An infinite-Z meter draws no contact current with the load OUT.
    const req = R * f * (1 - f) + Rc;
    const v = s.loaded ? v0 * G.load / (G.load + req) : v0;
    s.voltage = Math.round(v * 1000) / 1000; // Infinite-Z meter; native 1 mV only.
  };
  // Private, conservative uncertainty bound over the entire permitted travel.
  // Both voltages have half-count uncertainty; df also covers inferring f from V0/5.
  // The bound and end-to-end target remain identical at every position.
  const e = 0.0005, a = G.min / G.length, b = G.max / G.length;
  const q = Math.min(a * (1 - a), b * (1 - b)), df = e / G.volts;
  const vmin = G.volts * a * G.load / (G.load + R * a * (1 - a));
  const dr = e * (2 * G.load / q + R) / (vmin - e);
  const tolerance = (q * dr + R * df) / (q - df);
  update();
  const state = s; // Mutable session bookkeeping is required by createBenchTask.
  function turn(control, turns) {
    guard(true);
    finite(turns, 'turns');
    if (control !== 'position') return false; // A missed mesh is a harmless no-op.
    s.position = Math.max(G.min, Math.min(G.max, s.position + G.pitch * turns));
    update(); // Mechanical stops, never an open contact.
    return true;
  }
  function press(control) {
    guard(true);
    if (control !== 'load') return false;
    s.loaded = !s.loaded; // Switch inserts/removes the precision wiper-to-ground load.
    update();
    return true;
  }
  function advance(dt) {
    guard(); finite(dt, 'dt');
    if (dt < 0 || !Number.isFinite(s.t + dt)) throw new RangeError('dt');
    s.t += dt; // Ideal regulated circuit settles immediately; no artificial drift.
  }
  function read() { guard(); return { voltage: s.voltage }; }
  function answer(value) {
    guard(true); record(value, ['action', 'resistance'], 'answer');
    if (value.action !== undefined && value.action !== 'answer') throw new TypeError('answer.action');
    // Finite but unphysical answers are graded as failures, not rejected.
    const resistance = finite(value.resistance, 'answer.resistance');
    const correct = Math.abs(resistance - R) <= tolerance;
    s.result = Object.freeze({ correct, submitted: Object.freeze({ resistance }),
      checks: Object.freeze({ resistance: correct }) });
    s.phase = correct ? 'success' : 'failed';
    return s.result;
  }
  function destroy() { dead = true; }
  return { state, turn, press, advance, read, answer, destroy };
}
