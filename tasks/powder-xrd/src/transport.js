import {reflections} from './physics.js';
import {MATERIAL, materialFor} from './transport-material.js';
import {OPTICS, apertureFrame, cylinderExit} from './transport-geometry.js';

export const SIGMA_RAD = OPTICS.residualFwhmDeg * Math.PI / 180 / Math.sqrt(8 * Math.log(2));
// Integral on 4pi. Extending the Gaussian's theta limits to +/-infinity gives
// this expression; endpoint tails for every retained reflection are negligible.
export function coneNormalization(betaRad, sigma = SIGMA_RAD) {
 if (!(Number.isFinite(betaRad) && betaRad > 0 && betaRad < Math.PI && Number.isFinite(sigma) && sigma > 0)) throw Error('Invalid cone phase');
 return 2 * Math.PI * Math.sin(betaRad) * Math.sqrt(2 * Math.PI) * sigma * Math.exp(-sigma * sigma / 2);
}
export function conePhase(thetaRad, betaRad, sigma = SIGMA_RAD) {
 const u = (thetaRad - betaRad) / sigma;
 return Math.exp(-.5 * u * u) / coneNormalization(betaRad, sigma);
}
export function phaseLines(sample, latticeNm) {
 const peaks = reflections(sample, latticeNm), sum = peaks.reduce((s, p) => s + p.strength, 0);
 return peaks.map(p => {
  const beta = p.angle * Math.PI / 180;
  return {N: p.N, beta, weight: p.strength / sum, scale: p.strength / sum / coneNormalization(beta)};
 });
}

// Positive Gauss-Legendre nodes/weights generated numerically, not a spectrum table.
export function gaussLegendre(n, lo, hi) {
 if (!Number.isInteger(n) || n < 1 || n > 512 || !Number.isFinite(lo) || !Number.isFinite(hi) || hi < lo) throw Error('Invalid Gauss interval');
 const result = Array(n), half = (hi - lo) / 2, centre = (hi + lo) / 2;
 const polynomial = x => {
  let previous = 1, current = x;
  for (let k = 2; k <= n; k++) { const next = ((2*k-1)*x*current - (k-1)*previous)/k; previous = current; current = next; }
  return [current, n * (x * current - previous) / (x*x - 1)];
 };
 for (let i = 0; i < Math.ceil(n / 2); i++) {
  let x = Math.cos(Math.PI * (i + .75) / (n + .5));
  for (let iteration = 0; iteration < 30; iteration++) {
   const [p, derivative] = polynomial(x), delta = p / derivative; x -= delta;
   if (Math.abs(delta) < 2e-15) break;
  }
  const [, derivative] = polynomial(x), weight = half * 2 / ((1 - x*x) * derivative * derivative);
  result[i] = {position: centre - half*x, weight}; result[n-1-i] = {position: centre + half*x, weight};
 }
 return result;
}

export function volumeQuadrature({grid = OPTICS.productionGrid, tube = OPTICS.tube,
 beamWidthMm = OPTICS.beam.widthMm, beamHeightMm = OPTICS.beam.heightMm} = {}) {
 if (!Object.values(tube).every(Number.isFinite) || !(tube.innerRadiusMm > 0 && tube.outerRadiusMm > tube.innerRadiusMm &&
  tube.topMm > tube.bottomMm && tube.powderBottomMm >= tube.bottomMm && tube.powderTopMm <= tube.topMm &&
  tube.powderTopMm > tube.powderBottomMm)) throw Error('Invalid physical tube');
 for (const k of ['radial', 'azimuth', 'axial', 'apertureWidth', 'apertureHeight'])
  if (!Number.isInteger(grid[k]) || grid[k] < 1 || grid[k] > 512) throw Error('Invalid transport grid');
 if (!(Number.isFinite(beamWidthMm) && beamWidthMm >= 0 && Number.isFinite(beamHeightMm) && beamHeightMm >= 0)) throw Error('Invalid beam boundary');
 const bottom = Math.max(-beamHeightMm / 2, tube.powderBottomMm), top = Math.min(beamHeightMm / 2, tube.powderTopMm);
 if (!beamWidthMm || top <= bottom) return [];
 const dphi = 2 * Math.PI / grid.azimuth;
 const area = Math.PI * tube.innerRadiusMm ** 2 / (grid.radial * grid.azimuth);
 const axial = gaussLegendre(grid.axial, bottom, top), nodes = [];
 for (let i = 0; i < grid.radial; i++) {
  const radius = tube.innerRadiusMm * Math.sqrt((i + .5) / grid.radial);
  for (let j = 0; j < grid.azimuth; j++) {
   const phi = (j + .5) * dphi, x = radius * Math.cos(phi), y = radius * Math.sin(phi);
   if (Math.abs(y) > beamWidthMm / 2) continue;
   for (const z of axial) nodes.push({x, y, z: z.position, dV: area * z.weight});
  }
 }
 return nodes;
}

// Deterministic equal-area disc / Gauss-Legendre cubature of the specified integral.
// The cache stores only values calculated by this integral at requested actual
// angles. There is NO interpolated/hand-authored peak table and NO RNG here.
export function createFiniteVolumeModel({sample, latticeNm, radiusMm, offsetMm = 0,
 grid = OPTICS.productionGrid, tube = OPTICS.tube, packing = MATERIAL.packing,
 glassMuPerMm = MATERIAL.glassMuPerMm, efficiency = MATERIAL.detectorEfficiency,
 beamWidthMm = OPTICS.beam.widthMm, beamHeightMm = OPTICS.beam.heightMm,
 apertureWidthMm = OPTICS.aperture.widthMm, apertureHeightMm = OPTICS.aperture.heightMm,
 apertureTransmission = 1, apertureZMm = 0} = {}) {
 if (!(Number.isFinite(radiusMm) && radiusMm > 2 && Number.isFinite(offsetMm) && Math.abs(offsetMm) < radiusMm / 2) ||
     ![glassMuPerMm, apertureWidthMm, apertureHeightMm].every(v => Number.isFinite(v) && v >= 0) ||
     ![efficiency, apertureTransmission].every(v => Number.isFinite(v) && v >= 0 && v <= 1) || !Number.isFinite(apertureZMm)) throw Error('Invalid transport apparatus');
 const material = materialFor(sample, latticeNm, packing), lines = phaseLines(sample, material.latticeNm);
 const mu = material.muPerMm, ri2 = tube.innerRadiusMm ** 2, ro2 = tube.outerRadiusMm ** 2;
 const beamArea = beamWidthMm * beamHeightMm;
 const nodes = volumeQuadrature({grid, tube, beamWidthMm, beamHeightMm});
 const volumeMm3 = nodes.reduce((sum, p) => sum + p.dV, 0);
 const volume = nodes.map(p => {
  const inner = cylinderExit([p.x, p.y, p.z], [-1, 0, 0], tube.innerRadiusMm, tube.powderBottomMm, tube.powderTopMm);
  const outer = cylinderExit([p.x, p.y, p.z], [-1, 0, 0], tube.outerRadiusMm, tube.bottomMm, tube.topMm);
  const weight = material.coherentMuPerMm * p.dV / beamArea * efficiency * apertureTransmission *
   Math.exp(-mu * inner - glassMuPerMm * (outer - inner));
  return {...p, weight, innerC: p.x * p.x + p.y * p.y - ri2, outerC: p.x * p.x + p.y * p.y - ro2};
 });
 const receivers = [], apertureArea = apertureWidthMm * apertureHeightMm;
 const across = gaussLegendre(grid.apertureWidth, -apertureWidthMm / 2, apertureWidthMm / 2);
 const vertical = gaussLegendre(grid.apertureHeight, -apertureHeightMm / 2, apertureHeightMm / 2);
 for (const u of across) for (const v of vertical) receivers.push([u.position, v.position, u.weight * v.weight]);
 const cache = new Map(); let evaluations = 0;
 const perturbation = Math.hypot(tube.innerRadiusMm, beamHeightMm / 2) + Math.hypot(apertureWidthMm / 2, apertureHeightMm / 2);
 function integrate(alphaDeg) {
  if (!Number.isFinite(alphaDeg)) throw Error('Invalid physical angle');
  evaluations++;
  if (!volume.length || !mu || !efficiency || !apertureTransmission || !apertureArea) return 0;
  const frame = apertureFrame(alphaDeg, radiusMm, apertureZMm), [cx, cy, cz] = frame.centre, [c, s] = frame.normal;
  const centralDistance = Math.hypot(cx - offsetMm, cy, cz);
  const centralBeta = Math.acos(Math.max(-1, Math.min(1, (cx - offsetMm) / centralDistance)));
  const envelope = Math.asin(Math.min(1, perturbation / centralDistance));
  // Bound on direction changes from all volume/aperture points; beyond this
  // window every line is >12 sigma away (<~5.4e-32 of its phase maximum).
  const active = lines.filter(p => Math.abs(p.beta - centralBeta) <= envelope + 12 * SIGMA_RAD);
  if (!active.length) return 0;
  let probability = 0;
  for (const [u, v, cellArea] of receivers) {
   const ax = cx - s * u, ay = cy + c * u, az = cz + v;
   for (const p of volume) {
    const dx = ax - offsetMm - p.x, dy = ay - p.y, dz = az - p.z;
    const distance2 = dx * dx + dy * dy + dz * dz, inverseDistance = 1 / Math.sqrt(distance2);
    const nx = dx * inverseDistance, ny = dy * inverseDistance, nz = dz * inverseDistance;
    const incidence = Math.max(0, nx * c + ny * s);
    if (!incidence) continue;
    const A = nx * nx + ny * ny, B = p.x * nx + p.y * ny;
    let powderExit = A ? (-B + Math.sqrt(Math.max(0, B * B - A * p.innerC))) / A : Infinity;
    let outerExit = A ? (-B + Math.sqrt(Math.max(0, B * B - A * p.outerC))) / A : Infinity;
    // Finite *physical* powder and glass lengths, not the illuminated 1-mm slab.
    if (nz > 0) {
     powderExit = Math.min(powderExit, (tube.powderTopMm - p.z) / nz);
     outerExit = Math.min(outerExit, (tube.topMm - p.z) / nz);
    } else if (nz < 0) {
     powderExit = Math.min(powderExit, (tube.powderBottomMm - p.z) / nz);
     outerExit = Math.min(outerExit, (tube.bottomMm - p.z) / nz);
    }
    const transmission = Math.exp(-mu * powderExit - glassMuPerMm * Math.max(0, outerExit - powderExit));
    const theta = Math.acos(Math.max(-1, Math.min(1, nx)));
    let phase = 0;
    for (const line of active) { const t = (theta - line.beta) / SIGMA_RAD; phase += line.scale * Math.exp(-.5 * t * t); }
    probability += p.weight * transmission * phase * incidence * cellArea / distance2;
   }
  }
  return probability;
 }
 function probability(alphaDeg) {
  if (!cache.has(alphaDeg)) cache.set(alphaDeg, integrate(alphaDeg));
  return cache.get(alphaDeg);
 }
 return Object.freeze({probability, uncachedProbability: integrate, volumeMm3,
  rate(alphaDeg, postOpticsPhotonsPerSecond) {
   if (!(Number.isFinite(postOpticsPhotonsPerSecond) && postOpticsPhotonsPerSecond >= 0)) throw Error('Invalid source photon rate');
   return postOpticsPhotonsPerSecond * probability(alphaDeg);
  },
  stats: () => ({cachedAngles: cache.size, integralEvaluations: evaluations, volumeNodes: volume.length, receivingCells: receivers.length})});
}
