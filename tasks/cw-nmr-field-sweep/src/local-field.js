// SI magnetostatics, geometry in mm. No specimen/gamma data in this module.
// A uniformly magnetized hard sphere has exactly a dipolar exterior field.
// X-normal high-permeability parallel pole faces are represented by image
// dipoles with the SAME X moment, spaced by the full gap. Finite-pole and
// recoil-permeability limitations are quantified in README and physical tests.
export const ATTACHMENT = Object.freeze({
 minT: -.028, maxT: .028,
 offset: Object.freeze([0, -4.2, 0]),
 magnetRadius: 1.7, caseRadius: 1.8, stemRadius: .35,
 cellHalfEdge: .1, tubeInner: .3, tubeOuter: .6,
 imagePairs: 48,
});
// These are the actual legacy render coordinates, not the older unused
// illustrative layout in G.magnet. Keep the original 34 mm gap unchanged.
export const STATIC_SITE = Object.freeze({
 center: Object.freeze([365, 25, 175]), gap: 34,
 hallOffset: Object.freeze([12, 0, 0]), hallSize: Object.freeze([2, 9, 22]),
 rfInner: 6.2, collarInner: 4.7,
});
export function sweepSite(S) {
 return {center: S.magnet.center, gap: 2 * S.magnet.poleFace,
  hallOffset: S.magnet.hallOffset, hallSize: S.magnet.hallSize,
  rfInner: S.magnet.rfInner, collarInner: 4.8};
}

// Tesla vector for one A m² of signed X dipole moment; observation and source
// are relative to the sample center. Projection, not magnitude, is what the
// single-axis Hall head measures. Positive moment gives NEGATIVE sample Bx.
export function dipoleVector(pointMM, sourceMM, momentX = 1) {
 const r = pointMM.map((x, i) => (x - sourceMM[i]) * .001);
 const r2 = r.reduce((s, x) => s + x * x, 0), c = 1e-7 * momentX / r2 ** 1.5;
 return r.map((x, i) => c * (3 * r[0] * x / r2 - Number(i === 0)));
}
export function attachmentKernel(pointMM, site, imagePairs = ATTACHMENT.imagePairs) {
 const sum = dipoleVector(pointMM, ATTACHMENT.offset);
 for (let n = 1; n <= imagePairs; n++) for (const sign of [-1, 1]) {
  const p = [sign * n * site.gap, ATTACHMENT.offset[1], 0];
  const b = dipoleVector(pointMM, p);
  b.forEach((v, i) => { sum[i] += v; });
 }
 return sum;
}

// Tensor Gauss-Legendre volume rule over a 0.20 mm solid microcrystal.
// The inert fused-silica capillary contains no other resonant material.
// Resolve the stronger Y gradient with five nodes; three suffice in X/Z.
// Independent midpoint grids and line-location tests check this 45-node rule.
export function cellQuadrature() {
 const a = ATTACHMENT.cellHalfEdge, q = Math.sqrt(3 / 5);
 const one = [[-q, 5 / 18], [0, 4 / 9], [q, 5 / 18]], rows = [];
 const alongGradient = [[-.906179845938664, .118463442528095],
  [-.538469310105683, .239314335249683], [0, .284444444444444],
  [.538469310105683, .239314335249683], [.906179845938664, .118463442528095]];
 for (const [x, wx] of one) for (const [y, wy] of alongGradient) for (const [z, wz] of one)
  rows.push({point: [a * x, a * y, a * z], weight: wx * wy * wz});
 return rows;
}
export function createAttachment(residualFieldT, site) {
 const k = attachmentKernel([0, 0, 0], site)[0];
 const moment = residualFieldT / k;
 const vectorAt = p => attachmentKernel(p, site).map(v => v * moment);
 return Object.freeze({
  hallX: vectorAt(site.hallOffset)[0],
  cells: residualFieldT === 0 ? null : cellQuadrature().map(row => ({
   vector: vectorAt(row.point), weight: row.weight,
  })),
 });
}
export function spinField(uniformT, localVector) {
 const [x, y, z] = localVector, B = Math.hypot(uniformT + x, y, z);
 return {B, transverse: Math.sqrt(1 - (z / B) ** 2)};
}
export function attachmentClearances(site) {
 const a = ATTACHMENT, o = a.offset;
 const distanceToHall = Math.hypot(...o.map((x, i) =>
  Math.max(0, Math.abs(x - site.hallOffset[i]) - site.hallSize[i] / 2)));
 return {
  trimCaseToRF: site.rfInner - Math.abs(o[1]) - a.caseRadius,
  trimCaseToTube: Math.abs(o[1]) - a.caseRadius - a.tubeOuter,
  trimCaseToPole: site.gap / 2 - a.caseRadius,
  trimCaseToHall: distanceToHall - a.caseRadius,
  trimStemToCollar: site.collarInner - Math.abs(o[1]) - a.stemRadius,
  microcellToTube: a.tubeInner - Math.SQRT2 * a.cellHalfEdge,
 };
}
