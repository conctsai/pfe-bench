// SI hydrodynamics; image-plane motion is in µm and seconds.
export const KB = 1.380649e-23;
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const quantize = (x, q) => Number((Math.round(x / q) * q).toFixed(8));

export function randomSource(seed) {
 let a = seed >>> 0, spare = null;
 function uniform() {
  a = (a + 0x6d2b79f5) >>> 0;
  let t = Math.imul(a ^ (a >>> 15), a | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
 }
 function normal() {
  if (spare !== null) { const z = spare; spare = null; return z; }
  const r = Math.sqrt(-2 * Math.log(Math.max(1e-12, uniform())));
  const angle = 2 * Math.PI * uniform();
  spare = r * Math.sin(angle);
  return r * Math.cos(angle);
 }
 return {uniform, normal};
}

export function stokesEinstein(temperatureK, viscosityPaS, radiusUm) {
 if (!(temperatureK > 0 && viscosityPaS > 0 && radiusUm > 0))
  throw Error('Positive thermodynamic parameters required');
 return KB * temperatureK / (6 * Math.PI * viscosityPaS * radiusUm * 1e-6) * 1e12;
}

// Reflecting sample-chamber walls, not wrapping optical field boundaries.
export function reflect(x, halfWidth) {
 const length = 2 * halfWidth;
 const u = ((x + halfWidth) % (2 * length) + 2 * length) % (2 * length);
 return (u <= length ? u : 2 * length - u) - halfWidth;
}

export function brownianStep(position, dt, diffusion, velocity, normal, halfWidth = 120) {
 if (dt < 0 || diffusion < 0) throw Error('Negative time or diffusion');
 if (dt === 0) return [...position];
 const sigma = Math.sqrt(2 * diffusion * dt);
 return position.map((x, axis) => reflect(x + velocity[axis] * dt + sigma * normal(), halfWidth));
}

// Joint exact free Brownian endpoint / shutter-averaged position. The two
// Gaussian terms reproduce Var(average)=2De/3 and Cov(average,end)=De.
// If an exposure reaches a wall, resolve it with reflected short substeps.
export function expose(position, dt, exposureS, diffusion, velocity, normal, halfWidth = 120) {
 if (!(exposureS > 0 && exposureS <= dt)) throw Error('Invalid exposure');
 const start = brownianStep(position, dt - exposureS, diffusion, velocity, normal, halfWidth);
 const sigma = Math.sqrt(2 * diffusion * exposureS), end = [], image = [];
 for (let j = 0; j < 2; j++) {
  const z = normal(), w = normal();
  end[j] = start[j] + velocity[j] * exposureS + sigma * z;
  image[j] = start[j] + velocity[j] * exposureS / 2 + sigma * (z / 2 + w / Math.sqrt(12));
 }
 if ([...end, ...image].some(x => Math.abs(x) > halfWidth)) {
  let p = [...start]; const integral = [0, 0];
  for (let k = 0; k < 16; k++) {
   const q = brownianStep(p, exposureS / 16, diffusion, velocity, normal, halfWidth);
   for (let j = 0; j < 2; j++) integral[j] += (p[j] + q[j]) / 32;
   p = q;
  }
  return {end:p, image:integral};
 }
 return {end, image};
}

export function imageCentroid(position, umPerPixel, sigmaPx, normal, pixels = 512) {
 const xy = position.map(x => quantize(pixels / 2 + x / umPerPixel + sigmaPx * normal(), .05));
 return xy.some(x => x < 4 || x > pixels - 5) ? null : xy;
}

// Tracker computes only pixel-space moments of measured, quantized centroids.
// No diffusion, magnification, velocity or other specimen parameter enters.
export function displacementMoments(frames, lag) {
 if (!Number.isInteger(lag) || lag < 1) throw Error('Invalid lag');
 let pairs = 0, sx = 0, sy = 0, sr2 = 0;
 for (let t = lag; t < frames.length; t++) {
  const now = frames[t], before = frames[t - lag];
  for (let i = 0; i < Math.min(now.length, before.length); i++) {
   if (!now[i] || !before[i]) continue;
   const dx = now[i][0] - before[i][0], dy = now[i][1] - before[i][1];
   pairs++; sx += dx; sy += dy; sr2 += dx * dx + dy * dy;
  }
 }
 return pairs ? {pairs, mx:quantize(sx / pairs, .001), my:quantize(sy / pairs, .001), r2:quantize(sr2 / pairs, .01)}
  : {pairs:0, mx:null, my:null, r2:null};
}

// Camera detections are associated by measured proximity, never by hidden
// simulated particle identity. Unresolved overlapping spots are excluded.
export function linkCentroids(previous, spots, gatePx, sigmaPx) {
 const clear = spots.filter(Boolean).filter((p, i, all) =>
  !all.some((q, j) => i !== j && Math.hypot(p[0]-q[0], p[1]-q[1]) < 2.2 * sigmaPx));
 if (!previous.length) return [...clear].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
 const candidates = [];
 previous.forEach((p, i) => clear.forEach((q, j) => {
  if (!p) return;
  const d = Math.hypot(p[0]-q[0], p[1]-q[1]);
  if (d <= gatePx) candidates.push({i, j, d});
 }));
 candidates.sort((a, b) => a.d - b.d);
 const used = new Set(), linked = previous.map(() => null);
 for (const {i, j} of candidates) if (!linked[i] && !used.has(j)) {
  linked[i] = [...clear[j]]; used.add(j);
 }
 return linked;
}

export function pointSpreadSigma(defocusUm) { return 1.25 + .55 * defocusUm ** 2; }
export function sharpness(sigmaPx) { return Math.round(100 * (1.25 / sigmaPx) ** 2); }
export function lineDensity(x, lineXs, sigmaPx) {
 const contrast = lineXs.reduce((sum, center) => sum + 220 * 1.25 / sigmaPx * Math.exp(-.5 * ((x - center) / sigmaPx) ** 2), 0);
 return Math.round(clamp(12 + contrast, 0, 255));
}
