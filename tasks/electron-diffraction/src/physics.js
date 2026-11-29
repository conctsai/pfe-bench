import {G} from './geometry.js';

export const VOLTAGE_TAU = .12;
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// SI constants; wavelength conversion to nm occurs only at the output.
const H = 6.62607015e-34;
const ME = 9.1093837139e-31;
const E = 1.602176634e-19;
const C = 299792458;

export function wavelengthNM(kV) {
  if (!(kV > 0)) return Infinity;
  const kineticEnergy = E * kV * 1000;
  const momentum = Math.sqrt(
    2 * ME * kineticEnergy *
    (1 + kineticEnergy / (2 * ME * C * C))
  );
  return H / momentum * 1e9;
}

export function diffractionRadiusMM(kV, dNM) {
  const s = wavelengthNM(kV) / (2 * dNM);
  if (!(s > 0 && s < 1)) return Infinity;
  const angle = 2 * Math.asin(s);
  // Backward diffraction does not intersect the forward planar screen.
  return angle < Math.PI / 2
    ? G.screenDistance * Math.tan(angle)
    : Infinity;
}

export function relaxedKV(current, target, seconds) {
  // expm1 preserves precision for very short, explicitly requested waits.
  return clamp(
    current + (target - current) * -Math.expm1(-seconds / VOLTAGE_TAU),
    0, G.kVMax
  );
}

const gaussian = (r, center, sigma) =>
  Math.exp(-.5 * ((r - center) / sigma) ** 2);

// Linear relative phosphor intensity, sampled uniformly at 0.1 mm.
// Gaussian instrument response broadens ideal annular maxima. Focus changes
// response widths and peak brightness, never the diffraction angles.
export function phosphorProfile(kV, focus, power, d1, d2) {
  const profile = new Array(G.profileSamples).fill(0);
  if (!power || !(kV > 0)) return profile;

  const r1 = diffractionRadiusMM(kV, d1);
  const r2 = diffractionRadiusMM(kV, d2);
  const f2 = clamp(focus, G.focusMin, G.focusMax) ** 2;
  const spotSigma = .32 + .90 * f2;
  const ring1Sigma = .26 + .78 * f2;
  const ring2Sigma = .30 + .85 * f2;
  const excitation = clamp(kV / G.kVMin, 0, 1);

  // Width-dependent amplitudes approximate conserved integrated flux.
  const spotAmplitude = .96 * (.32 / spotSigma) ** 2;
  const ring1Amplitude = .66 * .26 / ring1Sigma;
  const ring2Amplitude = .48 * .30 / ring2Sigma;

  for (let i = 0; i < profile.length; i++) {
    const r = i * G.screenRadius / (G.profileSamples - 1);
    profile[i] = clamp(excitation * (
      spotAmplitude * gaussian(r, 0, spotSigma) +
      ring1Amplitude * gaussian(r, r1, ring1Sigma) +
      ring2Amplitude * gaussian(r, r2, ring2Sigma)
    ), 0, 1);
  }
  return profile;
}

export function displayKV(kV) {
  return Math.round(kV * 100) / 100;
}

export function displayCursorMM(y) {
  const value = Math.round(y * 10) / 10;
  return Object.is(value, -0) ? 0 : value;
}

// Equivalent radius on a perpendicular plane at L, for a point on the oblique
// detector. A diffraction cone is intersected; this is not an ellipse warp.
export function perpendicularRadiusMM(u,v,angleDeg=G.screenAngleDeg,L=G.screenDistance){
 const a=angleDeg*Math.PI/180;
 return L*Math.hypot(u*Math.cos(a),v)/(L-u*Math.sin(a));
}
