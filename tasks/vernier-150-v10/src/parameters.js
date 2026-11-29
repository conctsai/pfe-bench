export function randomStream(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pure, DOM-free parameter derivation, shared with the negative-case generator.
// Paired seeds consume exactly the same stream and override only the named factor.
export function deriveParameters(seed) {
  const family = seed === 1002 ? 1001 : seed === 1004 ? 1003 : seed;
  const rand = randomStream(family);
  let D = (2000 + Math.floor(rand() * 2501)) / 100;
  const wall = (300 + Math.floor(rand() * 501)) / 100;
  if (family === 1003) D = Math.floor(D) + 0.46;
  const d = +(D - (family === 1003 ? 4 + wall / 4 : wall)).toFixed(4);
  const H = (3000 + Math.floor(rand() * 5001)) / 100;
  let z = [-.10,-.08,-.06,-.04,0,.04,.06,.08,.10][Math.floor(rand()*9)];
  if (family === 1001) z = seed === 1002 ? 0.06 : 0;
  if (family === 1003) z = 0;
  if (seed === 1004) D = Math.floor(D) + 0.98;
  const shape = Object.fromEntries(['D', 'd', 'H'].map(k => [k, {
    amplitude: 0 * (0.002 + rand() * 0.006), phase: rand() * Math.PI * 2, // ideal mesh; preserve seeded random consumption
  }]));
  return {D, d, H, z, shape, initialOpening: 100 + rand() * 20,
    camera: {x: 70 + rand() * 10, y: 308 + rand() * 8,
      pxPerMm: 5 * (0.95 + rand() * 0.1), angle: (rand() * 2 - 1) * Math.PI / 180},
    slipSeed: Math.floor(rand() * 4294967296)};
}

// Hand-pushed displacement is approximate. A separate deterministic stream means
// repeated action sequences are reproducible for the same seed.
export function slideNoise(params, index, delta) {
  const rand = randomStream((params.slipSeed ^ 0xa511e9b3 ^ Math.imul(index, 0x85ebca6b)) >>> 0);
  return (2 * rand() - 1) * Math.min(0.4, 0.05 + 0.03 * Math.abs(delta));
}

