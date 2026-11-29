import {G} from './geometry.js';

export const rad = degrees => degrees * Math.PI / 180;
export const deg = radians => radians * 180 / Math.PI;
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// Coordinates: entrance pupil height y in mm, incident angle u in radians.
// At exit: height = A*y+B*u, angle = C*y+D*u.
export function rayTransfer(fo, fe, d) {
  return {
    A: 1 - d / fo,
    B: d,
    C: (d - fo - fe) / (fo * fe),
    D: 1 - d / fe
  };
}

// Positive nodes and weights of 16-point Gauss-Legendre quadrature.
const GL = [
  [0.0950125098376374, 0.1894506104550685],
  [0.2816035507792589, 0.1826034150449236],
  [0.4580167776572274, 0.1691565193950025],
  [0.6178762444026438, 0.1495959888165767],
  [0.7554044083550030, 0.1246289712555339],
  [0.8656312023878318, 0.0951585116824928],
  [0.9445750230732326, 0.0622535239386479],
  [0.9894009349916499, 0.0271524594117541]
];

// Antiderivatives of x^k * 2*sqrt(1-x*x)/PI, k=0,1,2.
// This is the exact horizontal marginal of a uniformly lit circular pupil.
function diskPrimitive(x) {
  x = clamp(x, -1, 1);
  const s = Math.sqrt(Math.max(0, 1 - x * x));
  const a = Math.asin(x);
  return [
    (a + x * s) / Math.PI,
    -2 * s * s * s / (3 * Math.PI),
    (a - x * (1 - 2 * x * x) * s) / (4 * Math.PI)
  ];
}

// Unnormalised angular moments of a defocused infinitesimal target line,
// after the relay field stop. b is the pupil's angular support radius.
function stoppedDisk(center, b, field) {
  const lo = Math.max(-1, (-field - center) / b);
  const hi = Math.min(1, (field - center) / b);
  if (hi <= lo) return [0, 0, 0];

  const a = diskPrimitive(lo), z = diskPrimitive(hi);
  const p = Math.max(0, z[0] - a[0]);
  const q = z[1] - a[1], r = z[2] - a[2];
  return [
    p,
    center * p + b * q,
    center * center * p + 2 * center * b * q + b * b * r
  ];
}

// Convolve the circular-pupil line spread with the finite, uniformly
// illuminated target stripe. Return moments after the fixed angular stop.
function lineProfile(center, b, halfWidth, field) {
  if (center - b - halfWidth >= field ||
      center + b + halfWidth <= -field) return null;

  // Exact full-profile moments; no quadrature or blur approximation here.
  if (Math.abs(center) + b + halfWidth <= field) {
    return {
      angleDeg: center,
      sigmaDeg: Math.sqrt(b * b / 4 + halfWidth * halfWidth / 3),
      fraction: 1
    };
  }

  // At afocality the finite target stripe remains finite, not a delta spike.
  if (b < 1e-10) {
    const lo = Math.max(-field, center - halfWidth);
    const hi = Math.min(field, center + halfWidth);
    if (hi <= lo) return null;
    return {
      angleDeg: (lo + hi) / 2,
      sigmaDeg: (hi - lo) / Math.sqrt(12),
      fraction: (hi - lo) / (2 * halfWidth)
    };
  }

  // Split at every field/pupil support transition, so quadrature never
  // crosses a discontinuous change between absent, partial and full flux.
  const cuts = [-halfWidth, halfWidth];
  for (const edge of [-field, field]) {
    for (const side of [-b, b]) {
      const x = edge + side - center;
      if (x > -halfWidth && x < halfWidth) cuts.push(x);
    }
  }
  cuts.sort((a, b) => a - b);

  const sum = [0, 0, 0];
  for (let i = 1; i < cuts.length; i++) {
    const mid = (cuts[i] + cuts[i - 1]) / 2;
    const half = (cuts[i] - cuts[i - 1]) / 2;
    if (!half) continue;
    for (const [node, weight] of GL) {
      for (const sign of [-1, 1]) {
        const m = stoppedDisk(center + mid + sign * half * node, b, field);
        const w = weight * half / (2 * halfWidth);
        for (let k = 0; k < 3; k++) sum[k] += w * m[k];
      }
    }
  }

  if (sum[0] <= 1e-12) return null;
  const mean = clamp(sum[1] / sum[0], -field, field);
  return {
    angleDeg: mean,
    sigmaDeg: Math.sqrt(Math.max(0, sum[2] / sum[0] - mean * mean)),
    fraction: clamp(sum[0], 0, 1)
  };
}

// Public measurement data only: no focal lengths, C, D or focus indicator.
// angleDeg and sigmaDeg are centroid and RMS width of the actual stopped
// profile. intensity is integrated flux, relative to a full-aperture line.
export function featureMarks({fo, fe, lengthMM, apertureMM, power}) {
  if (!power) return [];
  const {C, D} = rayTransfer(fo, fe, lengthMM);
  const b = deg(Math.abs(C) * apertureMM / 2);
  const halfWidth = Math.abs(D) * G.targetLineWidthDeg / 2;
  const throughput = (apertureMM / G.apertureMax) ** 2;
  const marks = [];

  for (let id = -G.targetHalfCount; id <= G.targetHalfCount; id++) {
    const center = D * id * G.targetStepDeg;
    const profile = lineProfile(center, b, halfWidth, G.fieldHalfDeg);
    if (!profile) continue;
    const intensity = throughput * profile.fraction;
    if (intensity <= 1e-9) continue;
    marks.push({
      id,
      angleDeg: profile.angleDeg,
      sigmaDeg: profile.sigmaDeg,
      intensity
    });
  }
  return marks;
}
