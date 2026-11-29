// Optical coordinates shared by finite-volume transport and the forthcoming
// approved-apparatus renderer. Local O=(0,0,0) is the original beam/circle centre.
// The stock tube is 80 mm long, not an 80-mm illuminated slab. Its beam intercept
// is 17 mm above its bottom to clear the original arm, pending mesh review.
const freeze = o => { if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
export const OPTICS = freeze({
 tube: {outerRadiusMm: .25, innerRadiusMm: .24, bottomMm: -17, topMm: 63,
  powderBottomMm: -16.99, powderTopMm: 62.99},
 beam: {widthMm: .5, heightMm: 1},
 aperture: {widthMm: .3, heightMm: 1},
 radiiMm: {bench: 185, module: 162},
 residualFwhmDeg: .18,
 productionGrid: {radial: 12, azimuth: 40, axial: 3, apertureWidth: 3, apertureHeight: 3},
 convergedGrid: {radial: 32, azimuth: 96, axial: 5, apertureWidth: 5, apertureHeight: 5}
});
export function apertureFrame(alphaDeg, radiusMm, centreZMm = 0) {
 if (!(Number.isFinite(alphaDeg) && Number.isFinite(radiusMm) && radiusMm > 0 && Number.isFinite(centreZMm))) throw Error('Invalid aperture pose');
 const a = alphaDeg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
 return {centre: [radiusMm * c, radiusMm * s, centreZMm], normal: [c, s, 0], tangent: [-s, c, 0], up: [0, 0, 1]};
}
export function aperturePoint(frame, tangentMm, verticalMm) {
 return frame.centre.map((p, i) => p + tangentMm * frame.tangent[i] + verticalMm * frame.up[i]);
}
// Positive distance from a point inside a finite cylinder to its first boundary.
// Direction need not be unit: returned parameter t has P+t*direction coordinates.
// The illuminated beam height is deliberately NOT an exit boundary.
export function cylinderExit(point, direction, radius, bottom, top) {
 const [x, y, z] = point, [vx, vy, vz] = direction;
 if (!(radius > 0 && top > bottom && [x,y,z,vx,vy,vz].every(Number.isFinite)) ||
     x*x + y*y > radius*radius + 1e-12 || z < bottom - 1e-12 || z > top + 1e-12 ||
     vx*vx + vy*vy + vz*vz === 0) throw Error('Ray must start inside the cylinder');
 const A = vx*vx + vy*vy, B = x*vx + y*vy, C = x*x + y*y - radius*radius;
 const side = A ? (-B + Math.sqrt(Math.max(0, B*B - A*C))) / A : Infinity;
 const end = vz > 0 ? (top - z) / vz : vz < 0 ? (bottom - z) / vz : Infinity;
 return Math.max(0, Math.min(side, end));
}
export function materialPaths(point, direction, tube = OPTICS.tube) {
 const powderEntry = cylinderExit(point, [-1, 0, 0], tube.innerRadiusMm, tube.powderBottomMm, tube.powderTopMm);
 const outerEntry = cylinderExit(point, [-1, 0, 0], tube.outerRadiusMm, tube.bottomMm, tube.topMm);
 const powderExit = cylinderExit(point, direction, tube.innerRadiusMm, tube.powderBottomMm, tube.powderTopMm);
 const outerExit = cylinderExit(point, direction, tube.outerRadiusMm, tube.bottomMm, tube.topMm);
 return {powderEntry, powderExit, glassEntry: Math.max(0, outerEntry - powderEntry), glassExit: Math.max(0, outerExit - powderExit)};
}
export function solidAngleCell(point, aperturePosition, normal, areaMm2) {
 if (!(Number.isFinite(areaMm2) && areaMm2 >= 0)) throw Error('Invalid receiving area');
 const delta = aperturePosition.map((v, i) => v - point[i]);
 const distance = Math.hypot(...delta);
 if (!(distance > 0)) throw Error('Coincident source and aperture');
 const direction = delta.map(x => x / distance);
 const cosine = Math.max(0, direction.reduce((s, x, i) => s + x * normal[i], 0));
 return {direction, distance, cosine, solidAngle: cosine * areaMm2 / (distance * distance)};
}
