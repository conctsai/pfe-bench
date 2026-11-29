import {THREE} from '../shared/stage.js';
import {G} from './geometry.js';
import {collimationOffsetDeg} from './physics.js';
import {makePrismCradle} from './prism-cradle.js';
import {makeTangentDrive} from './tangent-hardware.js';

// Fixed measuring prism with two sealed transverse lanes. A real moving
// illumination aperture selects position along its extrusion axis (local Y).
export function makeOpticalHead(stage, deck, H, {navy, enamel, brass, glass}) {
 const {box, cylinder, ring, mesh, bolt, materials: m} = stage;
 const cradle=makePrismCradle(stage,deck,H,{navy,brass}),moving=cradle.moving;
 const cell = new THREE.Group();
 cell.position.set(-5, 108, 2); moving.add(cell);
 box(cell, [88, 50, 7], [0, 0, 3.5], m.black);
 box(cell, [60, 44, 5], [0, 0, 9.5], m.metal);
 box(cell, [36, 38, 12], [0, 0, 18], enamel); // divided opal diffuser housing
 for (const y of [-9, 9]) {
  const lane=box(cell, [36, 12, .4], [0, y, 24.2], glass);
  lane.name=y<0?'sample-interface':'reference-interface';
 }
 // Opaque internal partition and perimeter seals end at the prism interface.
 box(cell, [36, 6, 12.4], [0, 0, 18.2], m.black);
 for (const y of [-17, 17]) box(cell, [36, 4, .4], [0, y, 24.2], brass);
 // Incident diffusing windows, matched to the two fluid lanes.
 for (const y of [-9, 9]) box(cell, [.2, 12, 9], [-18.1, y, 20.5], glass);
 const tri = new THREE.Shape();
 tri.moveTo(-18, 0); tri.lineTo(18, 0); tri.lineTo(-11, 22); tri.closePath();
 const pg = new THREE.ExtrudeGeometry(tri, {depth: 38, bevelEnabled: false, curveSegments: 1});
 pg.rotateX(Math.PI / 2); pg.translate(0, 19, 24.4); mesh(cell, pg, glass);
 // Open side-frame windows do not occult either selected illumination lane.
 for (const x of [-27, 27]) {
  for (const y of [-17, 17]) box(cell, [9, 8, 29], [x, y, 26.5], navy);
  box(cell, [9, 42, 3], [x, 0, 43], brass);
  for (const y of [-15, 15]) bolt(cell, [x, y, 44.6], 2.8);
 }
 for (const x of [-37, 37]) bolt(cell, [x, 0, 7.7], 3);
 H.print(cell, 'SEALED  S / R', [40, 5], [0, -22.1, 12], '#26333c', 'y');

 // Sodium lamp, kept at the same fixed wavelength and exposure.
 cylinder(moving, 15, 36, [-74, 108, 22], navy, 'x');
 cylinder(moving, 12, 2, [-55, 108, 22], enamel, 'x');
 for (const x of [-87, -82, -77]) ring(moving, 15, 17, 1.5, [x, 108, 22], m.black, 'x');
 box(moving, [32, 29, 5], [-76, 108, 4.5], m.black);

 // Plate has a literal 6 x 10 mm opening. Its 54 mm width covers the whole
 // lamp footprint at both ends; only geometric aperture/lane overlap passes.
 const slit = new THREE.Group();
 moving.add(slit);
 for (const y of [-15, 15]) box(slit, [2.2, 24, 18], [0, y, 0], m.black);
 for (const z of [-7, 7]) box(slit, [2.2, 6, 4], [0, 0, z], m.black);
 for (const y of [70, 146]) box(moving, [5, 4, 21], [-44, y, 21.5], navy);
 const guideRail = cylinder(moving, 1.4, 76, [-44, 108, 34], m.steel, 'y');
 // Knife witness wraps around, not through, the guide rod. Its tip ends
 // beside the legend instead of crossing the S/R lettering.
 box(slit, [4, 1, .6], [-1.2, 0, 8.5], brass);
 const witnessPost = cylinder(slit, .65, 6.4, [-2.5, 0, 12], brass);
 box(slit, [4, .6, .6], [-1, 0, 15.5], brass);
 box(moving, [6, 30, 1], [-40.5, 108, 36], navy);
 H.print(moving, 'S', [5, 5], [-40.5, 99, 36.6], '#eee9d8');
 H.print(moving, 'R', [5, 5], [-40.5, 117, 36.6], '#eee9d8');

 // Shared relay angle witness and kinematic collimation mirror. The lever is
 // above the dial and moves in its isolated envelope, not through the scale.
 cylinder(deck, 16, 9, [110, 111, 6.5], navy);
 cylinder(deck, 7, 40, [110, 111, 31], m.steel);
 const arm = new THREE.Group();
 arm.position.set(110, 111, 54); deck.add(arm);
 cylinder(arm, 15, 6, [0, 0, 0], brass);
 box(arm, [48, 10, 5], [34, 0, 0], navy);
 cylinder(arm, 9, 8, [59, 0, 0], m.black);
 cylinder(arm, 2, 11, [59, 0, 9.5], m.steel);
 bolt(arm, [0, 0, 3.7], 3);
 const tangent=makeTangentDrive(stage,deck,arm,{navy,brass});
 const mirror = new THREE.Group();
 mirror.position.set(59, 0, 15); arm.add(mirror);
 // Reflecting plate is in front of its pivot shaft, not penetrated by it.
 ring(mirror, 2.1, 3, 3, [0, 0, -.5], brass, 'z');
 box(mirror, [1.2, 16, 14], [3, 0, 0], m.metal);
 for (const y of [-8.5, 8.5]) box(mirror, [2, 1, 16], [3, y, 0], brass);
 for (const z of [-7.5, 7.5]) box(mirror, [2, 18, 1], [3, 0, z], brass);
 box(mirror, [G.zeroLeverThicknessMm, 64, G.zeroLeverThicknessMm], [0, -32, -4], brass);
 // Enclosed screw carrier at the lever's far end. The fine shaft is driven by
 // the front ZERO control; its physical travel and mirror angle share state.
 const datumRad = collimationOffsetDeg(0) * Math.PI / 360;
 const fixedRail = box(arm, [3, 60, 3],
  [59 + 30 * Math.sin(datumRad), -30 * Math.cos(datumRad), 3], navy);
 fixedRail.rotation.z = datumRad;
 const adjuster = new THREE.Group();
 adjuster.position.set(59 + 60 * Math.sin(datumRad), -60 * Math.cos(datumRad), 11);
 adjuster.rotation.z = datumRad; arm.add(adjuster);
 box(adjuster, [14, 4, 3], [6, 0, -8], navy);
 box(adjuster, [9, 6, 4], [9, 0, -5.5], navy);
 ring(adjuster, 1.15, 3.5, 9, [9, 0, 0], navy, 'x');
 const screw = cylinder(adjuster, 1, 14, [8.6, 0, 0], m.steel, 'x');
 const ball = mesh(adjuster, new THREE.SphereGeometry(1, 20, 12), m.steel, [1.6, 0, 0]);
 H.print(deck, 'INTERNAL AXIS θ', [78, 7], [158, 87, 2.1]);

 // Necessary calibration, all independent of the hidden liquid. No worked
 // reduction, target value, tolerance or instruction is on this certificate.
 box(deck, [78, 40, .2], [-10, 60, 2.1], m.black);
 box(deck, [76, 38, 2], [-10, 60, 3.2], enamel);
 const certificate = [
  [`R  REF nD ${G.referenceIndex.toFixed(4)}`, 72, 68, 6],
  ['S  SEALED SAMPLE', 64, 68, 6],
  [`nP ${G.prismIndex.toFixed(3)}`, 56, 58, 6],
  [`Na ${G.wavelengthNm.toFixed(1)} nm`, 48, 58, 5]
 ];
 for (const [text, y, w, h] of certificate) H.print(deck, text, [w, h], [-10, y, 4.3]);
 let penetration = 0;
 function update(state) {
  cradle.update(state);
  slit.position.set(-44, 99 + state.cellMm, 22);
  arm.rotation.z = -(state.thetaDeg - 58.5) * Math.PI / 180;
  tangent.update(state);
  mirror.rotation.z = collimationOffsetDeg(state.zeroMm) * Math.PI / 360;
  // Linear fine-screw travel; physics solves the exact spherical tangency.
  ball.position.x = state.zeroMm + G.zeroLeverThicknessMm / 2 + G.zeroBallRadiusMm;
  screw.position.x = ball.position.x + 7;
 }
 function audit() {
  // Exact translated plate faces vs the two visible guide-stop faces.
  const cy = slit.position.y;
  penetration = Math.max(penetration, 72 - (cy - 27), (cy + 27) - 144, 0);
  const relativeTilt = mirror.rotation.z - datumRad;
  const gap = ball.position.x * Math.cos(relativeTilt) -
   G.mirrorLeverMm * Math.sin(relativeTilt) -
   G.zeroLeverThicknessMm / 2 - G.zeroBallRadiusMm;
  // Numerical contact resolution is 1e-9 mm, far below any physical marking.
  penetration = Math.max(penetration, -gap - 1e-9, 0);
  const postRailGap = Math.abs(slit.position.x + witnessPost.position.x - guideRail.position.x) - .65 - 1.4;
  penetration = Math.max(penetration, -postRailGap, 0);
  // Plate x-envelope [-45.1,-42.9] clears the lamp face at -54 and the
  // open holder frame starting at -36.5 by >6 mm. Its z-envelope is [13,31].
  // The mirror/lever lower face is z=64.4, above all scale surfaces <=19.1.
  return Math.max(penetration,cradle.audit(),tangent.audit());
 }
 return {update, audit};
}
