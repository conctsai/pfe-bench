// SI for the wave law; apparatus coordinates and detector pixels are in mm.
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const quantize = (v, q) => Number((Math.round(v / q) * q).toFixed(9));

export function besselJ(n, x) {
 n = Math.abs(n);
 let term = 1;
 for (let k = 1; k <= n; k++) term *= x / (2 * k);
 let sum = term;
 for (let k = 1; k < 60; k++) {
  term *= -x * x / (4 * k * (n + k));
  sum += term;
  if (Math.abs(term) < 1e-17) break;
 }
 return sum;
}

export function diffraction({speed, frequencyMHz, wavelengthNm, index = 2.26,
 distanceMm, originMm = 0, powerW = 0, laser = true, interactionMm = .10}) {
 const lambda = wavelengthNm * 1e-9;
 const acousticPeriodM = speed / (frequencyMHz * 1e6);
 const beta = 1.75 * Math.sqrt(Math.max(0, powerW));
 const Q = 2 * Math.PI * lambda * interactionMm * 1e-3
  / (index * acousticPeriodM ** 2);
 const orders = [];
 // At beta <= 2.22, omitted orders carry less than 1e-14 of the power.
 for (let m = -10; m <= 10; m++) {
  const sinExternal = m * lambda / acousticPeriodM;
  const internal = Math.asin(clamp(sinExternal / index, -1, 1));
  const propagates = Math.abs(sinExternal) < 1;
  const external = propagates ? Math.asin(sinExternal) : null;
  orders.push({m, internal, external,
   xMm: propagates ? originMm + distanceMm * Math.tan(external) : null,
   powerMw: laser && propagates ? besselJ(m, beta) ** 2 : 0});
 }
 return {acousticPeriodM, beta, Q, orders};
}

// A 4096-pixel line sensor; each sample is a 12-bit intensity, not an exact
// theoretical spot coordinate. The Gaussian waist is 0.12 mm (one sigma).
export function scanDetector(orders, {pixels = 4096, pitchMm = .01,
 sigmaMm = .12, thresholdMw = .008} = {}) {
 const half = pixels * pitchMm / 2;
 const adc = new Array(pixels).fill(0);
 for (const o of orders) {
  if (o.xMm === null || o.powerMw < 1e-8) continue;
  const lo = Math.max(0, Math.floor((o.xMm - 4 * sigmaMm + half) / pitchMm));
  const hi = Math.min(pixels - 1, Math.ceil((o.xMm + 4 * sigmaMm + half) / pitchMm));
  for (let i = lo; i <= hi; i++) {
   const x = (i + .5) * pitchMm - half;
   adc[i] += o.powerMw * Math.exp(-.5 * ((x - o.xMm) / sigmaMm) ** 2);
  }
 }
 for (let i = 0; i < pixels; i++) adc[i] = Math.round(clamp(adc[i], 0, 1) * 4095);
 const peaks = [];
 const radius = Math.ceil(3.5 * sigmaMm / pitchMm);
 for (let i = radius; i < pixels - radius; i++) {
  if (adc[i] < thresholdMw * 4095 || adc[i] < adc[i - 1] || adc[i] <= adc[i + 1]) continue;
  let sum = 0, moment = 0;
  for (let j = i - radius; j <= i + radius; j++) {
   sum += adc[j]; moment += adc[j] * ((j + .5) * pitchMm - half);
  }
  peaks.push({xMm: quantize(moment / sum, pitchMm),
   intensityMw: quantize(adc[i] / 4095, .001)});
  i += radius;
 }
 // Normal incidence alignment puts the undiffracted beam within +/-0.4 mm.
 // Only detected peaks, never simulated m labels, determine order indexing.
 const zero = peaks.findIndex(p => Math.abs(p.xMm) <= .5);
 return {adc, peaks: peaks.map((p, i) => ({...p, order: zero < 0 ? null : i - zero})),
  pitchMm, halfWidthMm: half, zeroFound: zero >= 0};
}

export function sensorClearance(orders, halfWidthMm = 20.48, sigmaMm = .12) {
 const first = orders.filter(o => Math.abs(o.m) === 1);
 return Math.min(...first.map(o => o.xMm === null ? -Infinity
  : halfWidthMm - Math.abs(o.xMm) - 3.5 * sigmaMm));
}

export function speedFromPair(frequencyMHz, wavelengthNm, distanceMm, x0Mm, x1Mm) {
 const dx = x1Mm - x0Mm;
 return wavelengthNm * 1e-9 * frequencyMHz * 1e6
  / (dx / Math.hypot(distanceMm, dx));
}
