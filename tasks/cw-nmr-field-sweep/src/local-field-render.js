import {THREE} from '../shared/stage.js';
import {ATTACHMENT as A} from './local-field.js';

// All additional pieces are nonmagnetic except the sealed sphere. Its moment
// and polarity are deliberately not labelled. No display of an inferred field.
export function drawMicrocell(s, h, site, bottom, top, glass, specimen) {
 const root = s.root, m = s.materials, [cx, cy, cz] = site.center;
 const cream = s.mat('#d5d0b7', .05, .7), shell = s.mat('#786752', .15, .5);
 s.ring(root, A.tubeInner, A.tubeOuter, top - bottom,
  [cx, cy, (top + bottom) / 2], glass, 'z');
 s.cylinder(root, A.tubeOuter, .3, [cx, cy, bottom + .15], glass);
 s.cylinder(root, .9, 3, [cx, cy, top + 1.5], m.rubber);
 // Fused silica support and the only RF-active material: a 0.20 mm crystal.
 s.cylinder(root, .12, cz - A.cellHalfEdge - bottom,
  [cx, cy, (cz - A.cellHalfEdge + bottom) / 2], cream);
 s.box(root, Array(3).fill(2 * A.cellHalfEdge), [cx, cy, cz], specimen);
 const p = site.center.map((x, i) => x + A.offset[i]);
 s.mesh(root, new THREE.SphereGeometry(A.caseRadius, 40, 24), shell, p);
 s.cylinder(root, A.stemRadius, cz - A.caseRadius - bottom,
  [p[0], p[1], (cz - A.caseRadius + bottom) / 2], cream);
 // Plate is on the inert lower support, below all RF and pole envelopes.
 const z = bottom - 46, px = cx - 25;
 s.box(root, [27, 2, 2], [cx - 12.5, cy - 2.4, z], cream);
 s.box(root, [44, 1.2, 16], [px, cy - 4, z], m.black);
 h.print(root, 'SEALED REMANENT TRIM', [42, 4], [px, cy - 4.7, z + 3.5], '#f2eedf', 'y');
 h.print(root, 'ACTIVE CELL  0.20 mm', [40, 4], [px, cy - 4.7, z - 3.5], '#f2eedf', 'y');
}
