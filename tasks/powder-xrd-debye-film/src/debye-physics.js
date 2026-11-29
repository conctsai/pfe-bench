import {F} from './debye-geometry.js';

// Cu K-alpha1; equal-atom FCC (or diamond Si), random crystallite orientations.
// Lengths in nm for reciprocal space, mm for the camera, times in seconds.
export const EMULSION = Object.freeze({baseFog: .08, developmentFog: .00035,
 maxDensity: 2.8, grainsPerMm2: 40000, efficiency: .065, developmentTau: 15,
 diffuse: .003, fogRate: 4, illuminance: 246});
const rad = Math.PI / 180, deg = 180 / Math.PI;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function positive(x) { if (!(Number.isFinite(x) && x > 0)) throw Error('Positive physical parameter required'); }

export function powderCones(sample, lattice, wavelength = F.wavelength) {
 if (!['Si', 'FCC'].includes(sample)) throw Error('Unknown powder symmetry');
 const a = sample === 'Si' ? .54310 : lattice;
 positive(a); positive(wavelength);
 const limit = Math.floor(2 * a / wavelength), groups = new Map();
 // Enumerate reciprocal vectors, not a stored list of measured peak positions.
 for (let h = -limit; h <= limit; h++) for (let k = -limit; k <= limit; k++)
  for (let l = -limit; l <= limit; l++) {
   const N = h * h + k * k + l * l;
   if (!N || N * wavelength ** 2 >= 4 * a * a) continue;
   if ((h & 1) !== (k & 1) || (h & 1) !== (l & 1)) continue;
   if (sample === 'Si' && !(h & 1) && (h + k + l) % 4 !== 0) continue;
   groups.set(N, (groups.get(N) ?? 0) + 1);
  }
 const lines = [...groups].sort((a, b) => a[0] - b[0]).map(([N, multiplicity]) => {
  const q2 = N / (4 * a * a), theta = Math.asin(wavelength * Math.sqrt(q2));
  const angle = 2 * theta, basis = sample === 'Si' && N % 4 === 0 ? 2 : 1;
  // Gaussian atomic form factor, Debye-Waller B, unpolarized Lorentz/polarization.
  // Intensities illustrate an equal-atom powder, not chemical identification.
  const form = Math.exp(-2 * (.020 + .004) * q2);
  const integrated = multiplicity * basis * form * (1 + Math.cos(angle) ** 2) /
   (Math.sin(theta) ** 2 * Math.cos(theta));
  return {N, multiplicity, angle: angle * deg, radiance: integrated / Math.sin(angle)};
 });
 const first = lines[0]?.radiance ?? 1;
 return lines.map(p => ({...p, weight: p.radiance / first}));
}

export function coneIntersection(twoTheta, azimuth, radius = F.radius) {
 positive(radius);
 if (!(twoTheta > 0 && twoTheta < 180 && Number.isFinite(azimuth))) throw Error('Invalid cone');
 const a = twoTheta * rad, phi = azimuth * rad;
 const ray = [Math.cos(a), Math.sin(a) * Math.cos(phi), Math.sin(a) * Math.sin(phi)];
 const horizontal = Math.hypot(ray[0], ray[1]);
 if (horizontal < 1e-12) return null; // ray parallel to the cylinder axis
 const distance = radius / horizontal, point = ray.map(v => distance * v);
 return {point, s: radius * Math.atan2(point[1], point[0]), z: point[2]};
}
export function scatteringAngle(s, z, radius = F.radius) {
 positive(radius);
 return Math.acos(clamp(radius * Math.cos(s / radius) / Math.hypot(radius, z), -1, 1)) * deg;
}
export function angularWidth(radius = F.radius) {
 positive(radius);
 return Math.hypot(F.divergenceDeg, F.capillaryDiameter / radius * deg);
}
export function filmRate(s, z, lines, fluxPerSteradian, radius = F.radius) {
 positive(radius);
 const angle = scatteringAngle(s, z, radius), width = angularWidth(radius);
 let angular = EMULSION.diffuse * (1 + Math.cos(angle * rad) ** 2);
 for (const p of lines) {
  const u = (angle - p.angle) / width;
  if (Math.abs(u) < 3) angular += p.weight * Math.exp(-4 * Math.LN2 * u * u);
 }
 // dOmega/dA = cos(incidence)/distance^2 on x^2+y^2=R^2.
 return fluxPerSteradian * radius / (radius * radius + z * z) ** 1.5 * angular + EMULSION.fogRate;
}
export function opticalDensity(rate, exposure, development = F.developmentSeconds) {
 if (![rate, exposure, development].every(x => Number.isFinite(x) && x >= 0)) throw Error('Invalid film dose');
 const activeGrains = -Math.expm1(-EMULSION.efficiency * rate * exposure / EMULSION.grainsPerMm2);
 const developed = -Math.expm1(-development / EMULSION.developmentTau);
 return EMULSION.baseFog + EMULSION.developmentFog * development + EMULSION.maxDensity * developed * activeGrains;
}
export function transmissionAt(u, z, record) {
 const R = record.radius;
 if (Math.abs(u) > Math.PI * R || Math.abs(z) > F.filmWidth / 2) return null;
 const s = u/(record.shrink??1) - record.origin;
 // Physical entrance/exit holes for the incident beam and beam stop.
 if ((R * Math.sin(s / R)) ** 2 + z * z < 1.5 ** 2) return 1;
 const rate = filmRate(s, z, record.lines, record.flux, R);
 return 10 ** -opticalDensity(rate, record.exposure, record.development);
}

// This is the actual optical viewer raster, also used as the public pixel mirror.
// Each pixel averages transmitted light across its finite width; no peak finding.
export function filmRaster(record, carriage, zero, magnification) {
 positive(magnification);
 const width = F.rasterWidth, height = F.rasterHeight;
 const fieldWidth = F.viewerWidth / magnification, fieldHeight = F.viewerHeight / magnification;
 const grey = new Uint8Array(width * height), dx = fieldWidth / width;
 const samples = Math.max(1, Math.ceil(dx / (F.radius * angularWidth() * rad / 3)));
 for (let y = 0; y < height; y++) {
  const z = (.5 - (y + .5) / height) * fieldHeight;
  if (Math.abs(z) > F.filmWidth / 2) { grey.fill(232, y * width, (y + 1) * width); continue; }
  for (let x = 0; x < width; x++) {
   let light = 0;
   for (let j = 0; j < samples; j++) {
    const u = carriage + ((x + (j + .5) / samples) / width - .5) * fieldWidth;
    const t = transmissionAt(u, z, record);
    light += t === null ? 232 : EMULSION.illuminance * t;
   }
   grey[y * width + x] = Math.round(light / samples);
  }
 }
 return {width, height, grey, left: carriage + zero - fieldWidth / 2,
  right: carriage + zero + fieldWidth / 2, top: fieldHeight / 2, bottom: -fieldHeight / 2,
  center: carriage + zero, magnification, sample: record.sample, exposure: record.exposure};
}
