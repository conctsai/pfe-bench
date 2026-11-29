// Pure deterministic state utilities. No DOM, wall clock, or global random source.
export const clone = x => JSON.parse(JSON.stringify(x));
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const rad = x => x * Math.PI / 180;
export function finite(x, name = 'value') {
  if (!Number.isFinite(x)) throw new TypeError(`${name} must be finite`);
  return x;
}
export function stableKey(x) {
  if (Array.isArray(x)) return `[${x.map(stableKey).join(',')}]`;
  if (x && typeof x === 'object') return `{${Object.keys(x).sort().map(k => `${JSON.stringify(k)}:${stableKey(x[k])}`).join(',')}}`;
  return JSON.stringify(x);
}
export function hashSeed(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
export function createRng(seed = 1) {
  const origin = hashSeed(seed);
  let state = origin;
  return {
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ state >>> 15, state | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    },
    uniform(lo = 0, hi = 1) { return lo + (hi - lo) * this.next(); },
    int(lo, hi) { return Math.floor(this.uniform(lo, hi + 1)); },
    fork(label) { return createRng(`${origin}/${label}`); },
    snapshot() { return {state}; },
    restore(s) { state = s.state >>> 0; },
  };
}
export function boundedNoise(rng, amplitude) { return rng.uniform(-Math.abs(amplitude), Math.abs(amplitude)); }
// Finite support (unlike Gaussian tails): useful for a documented error budget.
export function triangularNoise(rng, amplitude) { return (rng.next() - rng.next()) * Math.abs(amplitude); }
export function handDelta(rng, delta, {base = .01, relative = .01, cap = .2} = {}) {
  finite(delta);
  return delta === 0 ? 0 : delta + boundedNoise(rng, Math.min(cap, base + relative * Math.abs(delta)));
}
// Use on an independently integrated display/proxy state, never as a secrecy boundary.
export function quantize(value, step = .25, phase = 0) {
  if (!(step > 0)) throw new RangeError('step must be positive');
  return Math.round((value - phase) / step) * step + phase;
}
export function createClock({hz = 240, onStep = () => {}} = {}) {
  let ticks = 0, fraction = 0;
  return {
    advance(seconds) {
      if (finite(seconds) < 0) throw new RangeError('negative time');
      fraction += seconds * hz;
      const n = Math.floor(fraction + 1e-9);
      for (let i = 0; i < n; i++) { ticks++; onStep(1 / hz, ticks); }
      fraction -= n;
    },
    time: () => ticks / hz,
    snapshot: () => ({ticks, fraction, hz}),
    restore(s) { if (s.hz !== hz) throw new Error('clock frequency mismatch'); ticks = s.ticks; fraction = s.fraction; },
  };
}
