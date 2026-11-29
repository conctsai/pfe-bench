import {THREE} from '../shared/stage.js';
import {G} from './geometry.js';

// Approved 80-mm stock capillary assembly. Optical cylinder dimensions come
// through G.mount from the reviewed OPTICS module; names support mesh tests.
export function buildSpecimenMount(stage, layout, fccLocalX, materials) {
 const {root, cylinder, ring, mesh, materials: m} = stage;
 const {copper, glass, powder, amber} = materials;
 const M = G.mount, [cx, cy, cz] = layout.ring.center, bz = layout.ring.beamZ;
 const named = (object, name) => { object.name = name; return object; };
 const midpoint = (lo, hi) => bz + (lo + hi) / 2;
 const carousel = named(new THREE.Group(), 'specimen-carousel');
 carousel.position.set(cx, cy - M.station, 0); root.add(carousel);
 named(cylinder(carousel, M.carrierRadius, M.carrierTop - M.carrierBottom,
  [0, 0, midpoint(M.carrierBottom, M.carrierTop)], m.metal), 'specimen-carrier');
 named(ring(carousel, M.raceInner, M.raceOuter, M.raceTop - M.raceBottom,
  [0, 0, midpoint(M.raceBottom, M.raceTop)], m.metal, 'z'), 'specimen-rim-race');

 // Rim support avoids the original solid pedestal intersecting the detector hub.
 // Three passive rollers constrain the index disc; they are not sample spinners.
 M.rollerAngles.forEach((degrees, i) => {
  const a = degrees * Math.PI / 180;
  const x = cx + M.rollerOrbit * Math.cos(a), y = cy - M.station + M.rollerOrbit * Math.sin(a);
  const bottom = cz + M.postBottomAboveRing, top = bz + M.flangeBottom;
  named(cylinder(root, M.postRadius, top - bottom, [x, y, (bottom + top) / 2], m.black), 'changer-post-' + i);
  named(cylinder(root, M.flangeRadius, M.flangeTop - M.flangeBottom,
   [x, y, midpoint(M.flangeBottom, M.flangeTop)], copper), 'changer-flange-' + i);
  named(cylinder(root, M.rollerRadius, M.guideTop - M.flangeTop,
   [x, y, midpoint(M.flangeTop, M.guideTop)], m.metal), 'changer-guide-' + i);
 });

 for (const sample of ['Si', 'FCC']) {
  const sy = sample === 'Si' ? M.station : -M.station;
  const sx = sample === 'Si' ? 0 : fccLocalX;
  // Actual eccentric hole: outer holder stays on its original carousel station.
  const shape = new THREE.Shape(); shape.absarc(0, 0, M.holderRadius, 0, 2 * Math.PI, false);
  const hole = new THREE.Path(); hole.absarc(sx, 0, M.socketRadius, 0, 2 * Math.PI, true);
  shape.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(shape, {depth: M.socketTop - M.socketBottom,
   bevelEnabled: false, curveSegments: 64});
  named(mesh(carousel, g, copper, [0, sy, bz + M.socketBottom]), 'socket-' + sample);
  // 9-mm-long gentle compliant ferrule closes the 0.01-mm radial clearance;
  // the original carrier top supports the quartz bottom without a buried joint.
  named(ring(carousel, M.glassRadius, M.socketRadius, M.socketTop - M.socketBottom,
   [sx, sy, midpoint(M.socketBottom, M.socketTop)], m.rubber, 'z'), 'socket-liner-' + sample);

  // Hollow glass and bottom seal: no solid glass in the powder volume.
  named(cylinder(carousel, M.glassRadius, M.powderBottom - M.glassBottom,
   [sx, sy, midpoint(M.glassBottom, M.powderBottom)], glass), 'glass-bottom-' + sample);
  named(ring(carousel, M.powderRadius, M.glassRadius, M.powderTop - M.powderBottom,
   [sx, sy, midpoint(M.powderBottom, M.powderTop)], glass, 'z'), 'glass-wall-' + sample);
  named(cylinder(carousel, M.glassRadius, M.glassTop - M.powderTop,
   [sx, sy, midpoint(M.powderTop, M.glassTop)], glass), 'glass-top-' + sample);
  named(cylinder(carousel, M.powderRadius, M.powderTop - M.powderBottom,
   [sx, sy, midpoint(M.powderBottom, M.powderTop)], sample === 'Si' ? powder : amber), 'powder-' + sample);
  named(ring(carousel, M.glassRadius, M.lidRadius, M.glassTop - M.lidLipBottom,
   [sx, sy, midpoint(M.lidLipBottom, M.glassTop)], m.black, 'z'), 'cap-lip-' + sample);
  named(cylinder(carousel, M.lidRadius, M.lidTop - M.glassTop,
   [sx, sy, midpoint(M.glassTop, M.lidTop)], m.black), 'cap-lid-' + sample);
 }
 return carousel;
}
