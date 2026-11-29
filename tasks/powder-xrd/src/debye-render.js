import {THREE, createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {F, FILM_KNOBS, FILM_BUTTONS} from './debye-geometry.js';
import {drawFilmViewer, drawFilmStatus} from './debye-viewer.js';

export function makeFilmRenderer(canvas, state, renderSize, read) {
 const stage = createStage(canvas, {renderSize});
 const {root, materials: m, box, cylinder, ring, texture, panel, mesh} = stage;
 const h = hardware(stage), bronze = stage.mat('#8b6541', .65, .4);
 const cream = stage.mat('#e4dfd1', .12, .67), green = stage.mat('#36665e', .42, .48);
 const red = stage.mat('#ae4939', .12, .45), filmMat = stage.mat('#696058', .03, .65);
 filmMat.side = THREE.DoubleSide;
 const label = (s, size, p, color) => h.print(root, s, size, p, color);
 box(root, F.bench.size, F.bench.center, m.bench);
 for (const [part, material] of [[F.cameraBase, bronze], [F.viewer, green]]) {
  h.housing(root, part.size, part.center, material, 8);
  box(root, [part.size[0] - 8, part.size[1] - 8, 1],
   [part.center[0], part.center[1], part.center[2] + part.size[2] / 2 + .1], cream);
 }
 const [cx, cy, bz] = F.camera.center, R = F.radius;
 cylinder(root, R + 10, 12, [cx, cy, F.camera.floorZ - 6], bronze);
 cylinder(root, R - 1, 2, [cx, cy, F.camera.floorZ + 1], m.black);
 for (const z of [bz - F.filmWidth / 2 - 2, bz + F.filmWidth / 2 + 2])
  ring(root, R + F.filmThickness, R + 6, 3, [cx, cy, z], m.metal, 'z');
 // True cylindrical recording surface, with entrance and exit apertures. The
 // opaque emulsion stays latent in the camera; developed film moves to the viewer.
 const vertices = [], uv = [];
 const point = (a, z) => [R * Math.cos(a), R * Math.sin(a), z];
 const addQuad = (a, b, loA, loB, hiA, hiB) => {
  const p = [point(a, loA), point(b, loB), point(b, hiB), point(a, hiA)];
  for (const i of [0, 1, 2, 0, 2, 3]) { vertices.push(...p[i]); uv.push(0, 0); }
 };
 for (let i = 0; i < 720; i++) {
  const a = -Math.PI + i * Math.PI / 360, b = a + Math.PI / 360;
  const ha = Math.sqrt(Math.max(0, 1.5 ** 2 - (R * Math.sin(a)) ** 2));
  const hb = Math.sqrt(Math.max(0, 1.5 ** 2 - (R * Math.sin(b)) ** 2));
  addQuad(a, b, -F.filmWidth / 2, -F.filmWidth / 2, -ha, -hb);
  addQuad(a, b, ha, hb, F.filmWidth / 2, F.filmWidth / 2);
 }
 const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
 fg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); fg.computeVertexNormals();
 const curvedFilm = mesh(root, fg, filmMat, [cx, cy, bz]);
 curvedFilm.castShadow = false; // A thin two-sided emulsion must not self-shadow twice.
 // Fixed Cu source, collimator, central capillary and transmitted-beam stop.
 cylinder(root, 22, 76, [cx - 169, cy, bz], bronze, 'x');
 for (let i = 0; i < 7; i++) ring(root, 22, 26, 2, [cx - 197 + 9 * i, cy, bz], m.black, 'x');
 box(root, [20, 49, 45], [cx - 122, cy, bz], m.black);
 cylinder(root, 6, 42, [cx - 91, cy, bz], m.metal, 'x');
 cylinder(root, 2, 2, [cx - 69, cy, bz], m.ink, 'x');
 cylinder(root, 8, 27, [cx + R + 24, cy, bz], m.black, 'x');
 for (const x of [cx - 177, cx - 126, cx + R + 24])
  box(root, [12, 23, 23], [x, cy, 80], bronze);
 label('Cu Kα1', [70, 12], [cx - 169, cy - 3, bz + 24]);
 label('STOP', [39, 8], [cx + R + 23, cy - 21, 70]);
 const carousel = new THREE.Group(); root.add(carousel); carousel.position.set(cx, cy - 10, 0);
 cylinder(root, 7, 8, [cx, cy - 10, 87], bronze);
 cylinder(carousel, 16, 4, [0, 0, 92], m.metal);
 for (const y of [-10, 10]) {
  cylinder(carousel, 3, 9, [0, y, 98], bronze);
  cylinder(carousel, .3, 16, [0, y, bz + 2], m.white);
  cylinder(carousel, F.capillaryDiameter / 2, 8, [0, y, bz], cream);
 }
 // Engraved beam-direction arrow, not visible X rays.
 box(root, [118, .8, .25], [cx - 152, cy - 48, 69.3], m.ink);
 for (const sign of [-1, 1]) {
  const a = box(root, [8, .8, .25], [cx - 97, cy - 48 + sign * 2.5, 69.3], m.ink); a.rotation.z = -sign * Math.PI / 4;
 }
 label('BEAM  +x', [79, 9], [cx - 151, cy - 62, 69.5]);
 // Diameter witness marks have the same endpoints as the recording cylinder.
 box(root, [2 * R, .7, .2], [cx, 32, 69.3], m.ink);
 for (const sign of [-1, 1]) box(root, [.7, 13, .2], [cx + sign * R, 34, 69.3], m.ink);
 label('D 114.60 mm', [113, 9], [cx, 19, 69.5]);
 label('DEBYE–SCHERRER  /  SHIELD CUTAWAY', [388, 10], [310, 255, 69.5]);

 const plate = texture(1254, 174, c => {
  c.fillStyle = '#eee4c7'; c.fillRect(0, 0, 1254, 174); c.fillStyle = '#26343a';
  c.font = '28px sans-serif';
  c.fillText('Cu Kα1  λ = 0.15406 nm   |   R = 57.30 mm   D = 114.60 mm', 18, 38);
  c.fillText('Si STANDARD  a = 0.54310 nm   |   UNKNOWN POWDER: FCC', 18, 89);
  c.fillText('Si 2θ: 111  28.442°    220  47.302°    311  56.121°', 18, 141);
 });
 panel(root, F.plaque.size, F.plaque.center, plate);
 const viewer = texture(1250, 600, () => {}), status = texture(1212, 168, () => {});
 for (const [part, tex] of [[F.face, viewer], [F.status, status]]) {
  box(root, [part.size[0] + 4, part.size[1] + 4, 1], [part.center[0], part.center[1], part.center[2] - .8], m.black);
  const face = panel(root, part.size, part.center, tex); if (face) face.castShadow = false;
 }
 label('LIGHT-TIGHT PROCESSOR  /  60 s', [346, 9], [865, -152, 100]);
 const knobs = {}, titles = {exposure: 'EXPOSURE', cursor: 'CARRIAGE', zero: 'ZERO', scale: 'MAGNIFICATION'};
 const pitches = {exposure: '30 s / rev', cursor: '10 mm / rev', zero: '0.10 mm / rev', scale: '1× / 2× / 4× / 8×'};
 for (const id of FILM_KNOBS) {
  const p = F.controls[id]; ring(root, 18, 22, 1, [p[0], p[1], 98.5], m.metal, 'z');
  knobs[id] = h.dialKnob(root, p, 17); stage.register(id, knobs[id], ['turn']);
  label(titles[id], [110, 10], [p[0], p[1] + 33, 99.5]);
  label(pitches[id], [111, 9], [p[0], p[1] - 34, 99.5]);
 }
 const titlesB = {power: 'TUBE ON / OFF', sample: 'Si ↔ FCC', run: 'EXPOSE / STOP', process: 'DEVELOP / VIEW'};
 for (const id of FILM_BUTTONS) {
  const p = F.controls[id]; cylinder(root, 15, 2, [p[0], p[1], 69.2], m.metal);
  const cap = cylinder(root, 12, 5, p, id === 'power' ? red : id === 'process' ? bronze : green);
  stage.register(id, cap, ['press']); label(titlesB[id], [91, 9], [p[0], p[1] - 28, 69.5]);
 }
 const carriage = new THREE.Group(); root.add(carriage);
 // The comparator's film feed is a bounded one-axis lead-screw mechanism.
 box(root, [408, 5, 3], [865, -34, 101], m.metal);
 const stops = [865 - F.carriageLimit - 5.7, 865 + F.carriageLimit + 5.7]
  .map(x => box(root, [4, 13, 9], [x, -34, 102.5], bronze));
 const carriageBlock = box(carriage, [7, 11, 4], [0, 0, 0], red);
 const lamp = stage.mat('#4c3429', .05, .4);
 cylinder(root, 3.5, 2, [F.controls.power[0] + 24, -111, 70.5], lamp);
 const baseRender = stage.render; let last = '', maxPenetration = 0, endClearance = Infinity;
 function sync() {
  carousel.rotation.z = state.sampleAngle;
  curvedFilm.visible = ['fresh', 'exposing', 'exposed'].includes(state.filmStage);
  carriage.position.set(865 + state.carriage, -34, 104.5); // underside rests on the guide
  root.updateWorldMatrix(true, true);
  const blockBox = new THREE.Box3().setFromObject(carriageBlock);
  const stopBoxes = stops.map(o => new THREE.Box3().setFromObject(o));
  endClearance = Math.min(blockBox.min.x - stopBoxes[0].max.x, stopBoxes[1].min.x - blockBox.max.x);
  maxPenetration = Math.max(maxPenetration, -endClearance, 0);
  lamp.color.set(state.power ? '#de6b34' : '#4c3429');
  for (const id of FILM_KNOBS) {
   h.spin(knobs[id], -2 * Math.PI * state.winding[id] + Math.PI / 2);
   maxPenetration = Math.max(maxPenetration, 99 - (knobs[id].position.z - 3.5), 0);
  }
  const key = [state.power, state.warmup, state.sample, state.sampleAngle, state.exposure, state.exposedSeconds,
   state.processSeconds, state.running, state.processing, state.message, state.carriage, state.zero, state.scaleIndex, state.storedFilmNumber].join('/');
  if (key !== last) { const r = read(); drawFilmViewer(viewer, r); drawFilmStatus(status, r); last = key; }
 }
 sync();
 return {...stage, render(v) { sync(); baseRender(v); }, audit() {
  return {variant: state.variant, max_recorded_penetration: maxPenetration,
   scope: 'mm; knob underside/ring top and mesh-derived axial carriage/end-stop gap only; fixed bearings excluded.',
   carriage_end_clearance_mm: endClearance,
   camera_radius_mm: R, camera_diameter_mm: 2 * R, film_width_mm: F.filmWidth,
   carriage_mm: state.carriage, carriage_limits_mm: [-F.carriageLimit, F.carriageLimit],
   carriage_stop_violation_mm: Math.max(0, Math.abs(state.carriage) - F.carriageLimit),
   optical_magnification: F.magnifications[state.scaleIndex],
   field_width_mm: F.viewerWidth / F.magnifications[state.scaleIndex], controls: [...FILM_KNOBS, ...FILM_BUTTONS]};
 }};
}
