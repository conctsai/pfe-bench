// Pure powder-diffraction model. Angles are degrees, lengths nm, time s.
export const XRAY = Object.freeze({
 wavelength: 0.15406, siliconA: 0.54310,
 fccN: Object.freeze([3, 4, 8, 11, 12]),
 siliconN: Object.freeze([3, 8, 11, 16, 19, 24]),
 fwhm: 0.18, background: 24, deadTime: 8e-6,
 angleQuantum: 0.01, step: 0.04, latticeTolerance: 0.0006
});
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const quantize = (x, q) => Math.round(x / q) * q;
const rad = x => x * Math.PI / 180;
const deg = x => x * 180 / Math.PI;

export function braggAngle(a, n, wavelength = XRAY.wavelength) {
 if (!(a > 0 && n > 0 && wavelength > 0)) throw Error('Invalid crystal');
 const s = wavelength * Math.sqrt(n) / (2 * a);
 return s <= 1 ? 2 * deg(Math.asin(s)) : null;
}
export function latticeFromPeak(twoTheta, n, wavelength = XRAY.wavelength) {
 if (!(twoTheta > 0 && twoTheta < 180 && n > 0 && wavelength > 0))
  throw Error('Invalid Bragg reflection');
 return wavelength * Math.sqrt(n) / (2 * Math.sin(rad(twoTheta / 2)));
}
export function reflections(sample, lattice) {
 const standard = sample === 'Si';
 const n = standard ? XRAY.siliconN : XRAY.fccN;
 const strengths = standard ? [1, .60, .42, .24, .19, .13] : [1, .52, .38, .29, .14];
 return n.map((N, i) => ({N, angle: braggAngle(standard ? XRAY.siliconA : lattice, N), strength: strengths[i]}))
  .filter(p => p.angle !== null);
}
// Positive intrinsic zero means the encoder over-reads the physical 2theta.
export function physicalAngle(motorAngle, zeroError) { return motorAngle - zeroError; }
// Centre-ray geometry only: the detector remains on the original circle.
// Preserve the original floating-point angle exactly at zero displacement.
export function specimenRayAngle(alpha, radiusMm, axialMm) {
 if (axialMm === 0) return alpha;
 const a = rad(alpha);
 return deg(Math.atan2(radiusMm * Math.sin(a), radiusMm * Math.cos(a) - axialMm));
}
export function displayedAngle(motorAngle, trim) {
 return quantize(motorAngle + trim, XRAY.angleQuantum);
}
export function photonRate(twoTheta, peaks, flux = 5200) {
 let rate = XRAY.background + .075 * twoTheta;
 for (const p of peaks) {
  const u = (twoTheta - p.angle) / XRAY.fwhm;
  // Gaussian instrumental broadening of monochromatic powder lines.
  rate += flux * p.strength * Math.exp(-4 * Math.log(2) * u * u);
 }
 return rate;
}
// Non-paralyzable detector: pulse losses are significant but do not move peaks.
export function detectedRate(rate, deadTime = XRAY.deadTime) {
 return rate / (1 + rate * deadTime);
}
export function countPhotons(rate, dwell, random) {
 if (!(rate >= 0 && dwell > 0)) throw Error('Invalid counting interval');
 const mean = detectedRate(rate) * dwell;
 let counts;
 if (mean < 30) {
  const stop = Math.exp(-mean); let product = 1; counts = -1;
  do { counts++; product *= Math.max(1e-12, random()); } while (product > stop);
 } else {
  // Gaussian approximation to Poisson counting above 30 expected pulses.
  const z = Math.sqrt(-2 * Math.log(Math.max(1e-12, random()))) * Math.cos(2 * Math.PI * random());
  counts = Math.max(0, Math.round(mean + Math.sqrt(mean) * z));
 }
 return {counts, cps: Math.round(counts / dwell)};
}
