import {G} from './geometry.js';

export const rad = degrees => degrees * Math.PI / 180;
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const round = (x, places) => {
 const p = 10 ** places;
 return Math.round(x * p) / p;
};

// Deterministic parameter sampling only; never used to invent detector readings.
export function makeRNG(seed) {
 let s = seed >>> 0;
 return () => {
  s = (s + 0x6D2B79F5) >>> 0;
  let n = s;
  n = Math.imul(n ^ (n >>> 15), n | 1);
  n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
  return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
 };
}

const K = rad(G.halfDeviationDeg);
export function passbandAngle(lambdaNM) {
 return Math.asin(lambdaNM / (2 * G.grooveSpacingNM * Math.cos(K)));
}

export function playPosition(actual, commanded, backlash) {
 return clamp(actual, commanded - backlash / 2, commanded + backlash / 2);
}

// Native scale decoding, at one engraved fine division. The coarse pointer is
// geared to the unwrapped screw rotation; it supplies the completed turns only.
// Round before splitting so a coincident 0 mark carries into the next turn.
export function nativeScan(scanMM) {
 const x = round(scanMM, 2);
 const turns = Math.floor((x - G.scanMin + 1e-9) / G.scanPitch);
 return {turns, drumMM: round(x - G.scanMin - turns * G.scanPitch, 2)};
}

export function spotPositionMM(lambdaNM, phi) {
 const alpha = phi + K, beta0 = phi - K;
 const s = lambdaNM / G.grooveSpacingNM - Math.sin(alpha);
 if (s < -1 || s > 1) return Infinity; // No propagating first order.
 const delta = Math.asin(s) - beta0;
 if (Math.abs(delta) >= Math.PI / 2) return Infinity;
 return G.focalMM * Math.tan(delta);
}

const invRoot2Pi = 1 / Math.sqrt(2 * Math.PI);
const normalPDF = x => invRoot2Pi * Math.exp(-x * x / 2);

// Upper standard-normal tail for nonnegative x; absolute error < 8e-8.
function normalTail(x) {
 const t = 1 / (1 + .2316419 * x);
 return normalPDF(x) * t * (.319381530 + t * (-.356563782 +
  t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
}

// Smooth correction to max(u,0), evaluated without large-value cancellation.
function hingeTail(u, sigma) {
 const q = u / sigma;
 if (q > 10) return 0;
 return Math.max(0, sigma * normalPDF(q) - u * normalTail(q));
}

// Gaussian convolution of the normalized overlap of equal rectangular slits.
// Before convolution T(x)=max(1-|x|/width,0); no peak renormalization is applied.
export function slitTransmission(x, width, sigma) {
 if (!Number.isFinite(x) || !(width > 0) || !(sigma >= 0)) return 0;
 const a = Math.abs(x);
 if (sigma === 0) return Math.max(0, 1 - a / width);
 const correction = hingeTail(a + width, sigma) -
  2 * hingeTail(a, sigma) + hingeTail(Math.abs(a - width), sigma);
 return clamp((Math.max(width - a, 0) + correction) / width, 0, 1);
}

// Fraction of a uniform incident slit image transmitted by the exit aperture,
// convolved with the same Gaussian image blur. Equal widths reduce exactly to
// slitTransmission. No peak renormalization or answer-dependent shift is used.
export function rectangularTransmission(x, imageWidth, exitWidth, sigma) {
 if (!Number.isFinite(x) || !(imageWidth > 0) || !(exitWidth > 0)) return 0;
 const a = Math.abs(x), sum = (imageWidth + exitWidth) / 2;
 const difference = Math.abs(imageWidth - exitWidth) / 2;
 const overlap = Math.max(sum - a, 0) - Math.max(difference - a, 0);
 const correction = sigma === 0 ? 0 :
  hingeTail(a + sum, sigma) - hingeTail(a + difference, sigma) -
  hingeTail(Math.abs(a - difference), sigma) + hingeTail(Math.abs(a - sum), sigma);
 return clamp((overlap + correction) / imageWidth, 0, 1);
}

// Paraxial, zero-field limit retained for regression/error-budget checks.
// The live world uses raySignalMV (finite 3-D optics) and the timed photometer.
export function signalMV(phi, slitMM, lines, sigmaMM) {
 let intensity = 0;
 const alpha = phi + K;
 for (const line of lines) {
  const sineBeta = line.lambdaNM / G.grooveSpacingNM - Math.sin(alpha);
  if (Math.abs(sineBeta) >= 1) continue;
  // Equal 100 mm mirror-to-slit distances; grating anamorphic magnification.
  const imageWidth = slitMM * Math.cos(alpha) / Math.sqrt(1 - sineBeta * sineBeta);
  intensity += line.strength * rectangularTransmission(
   spotPositionMM(line.lambdaNM, phi), imageWidth, slitMM, sigmaMM);
 }
 // Constant lamp radiance: accepted entrance flux scales with the real width.
 // The amplifier's gain constant is referenced to the full 0.36 mm aperture.
 return G.gainMV * (slitMM / G.slitMax) * intensity;
}

// Renderer-only optical pose channel. Nothing is attached to serialized state.
const angles = new WeakMap();
export function bindGratingAngle(state, getter) {
 angles.set(state, getter);
 return () => angles.delete(state);
}
export function getGratingAngle(state) {
 return angles.get(state)?.() ?? null;
}
