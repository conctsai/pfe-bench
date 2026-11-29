import {THREE, createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G, auditCapillaryGeometry, capillaryGeometry, scaleTicks} from './geometry.js';

const TAU = Math.PI * 2;

function graduations(stage, parent, form, width, x, side) {
 const q = G.scale[form === 'meter-stick' ? 'stick' : 'reticle'];
 const ticks = scaleTicks(form), height = q.max - q.min;
 const texture = stage.texture(form === 'meter-stick' ? 320 : 224, 4096, (ctx, canvas) => {
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = form === 'meter-stick' ? '#f4e5b6' : '#edf4ef';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1d2e35';
  ctx.font = form === 'meter-stick' ? '77px sans-serif' : '66px sans-serif';
  for (const tick of ticks) {
   const y = h - (tick.valueMM - q.min) / height * h;
   const len = w * (tick.major ? .48 : tick.valueMM % 5 === 0 ? .35 : .24);
   ctx.fillRect(side > 0 ? w - len : 0, y - 1.7, len, 3.4);
   if (tick.major && tick.valueMM > q.min && tick.valueMM < q.max &&
     (form === 'meter-stick' || tick.valueMM % 5 === 0)) {
    ctx.fillText(tick.label, w * (side > 0 ? .26 : .73), y);
   }
  }
 });
 const panel = stage.panel(parent, [width, height], [x, q.faceY - .021, G.scale.zeroZ + (q.min + q.max) / 2], texture, 'y');
 if (panel) panel.castShadow = false;
}

function bathShape(immersed, fixedBodies) {
 const w = G.reservoir.innerWidth / 2, d = G.reservoir.innerDepth / 2;
 const s = new THREE.Shape();
 s.moveTo(-w, -d);
 s.lineTo(w, -d);
 s.lineTo(w, d);
 s.lineTo(-w, d);
 s.closePath();
 for (const {size, center} of fixedBodies) {
  const [x, y] = center, [w, d] = size.map(v => v / 2);
  const hole = new THREE.Path();
  hole.moveTo(x - w, y - d);
  hole.lineTo(x - w, y + d);
  hole.lineTo(x + w, y + d);
  hole.lineTo(x + w, y - d);
  hole.closePath();
  s.holes.push(hole);
 }
 if (immersed) {
  for (const x of G.tube.x) {
   const hole = new THREE.Path();
   hole.absarc(x, G.tube.y, G.tube.outerRadius, 0, TAU, true);
   s.holes.push(hole);
  }
 }
 return s;
}

export function makeCapillaryRenderer(canvas, state, renderSize) {
 const stage = createStage(canvas, {renderSize});
 const {root, materials: m} = stage;
 const hw = hardware(stage);
 const optical = state.form === 'optical-reticle';
 const transparent = (color, opacity) => {
  const material = stage.mat(color, .03, .2);
  Object.assign(material, {transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide});
  return material;
 };
 const glass = transparent('#8ebbc0', .17);
 const tubeGlass = transparent('#8fbbc8', .24);
 const bathSurface = transparent('#67a9b0', .27);
 const bathSide = transparent('#92c6c5', .24);
 const column = stage.mat('#1b5c75', .05, .4);
 const ink = stage.mat('#233b42', .2, .45);
 const material = {
  ...m, glass, wood: stage.mat('#bc9954'),
  'reticle-glass': stage.mat('#a4c9c8'),
  blue: stage.mat(optical ? '#3e7777' : '#3a5974', .42, .36),
  bronze: stage.mat('#a37d47', .6, .39),
 };
 const parts = new Map(), handles = [];
 const initial = capillaryGeometry(state);
 stage.box(root, [500, 360, 20], [0, 45, -10], m.bench);
 for (const part of initial.rigidBodies) {
  const {id, shape, size, center, radius, length, innerRadius, outerRadius, axis} = part;
  const finish = /^tube-\d$/.test(id) ? tubeGlass : material[part.material];
  let object;
  if (shape === 'box') object = stage.box(root, size, center, finish);
  else if (shape === 'cylinder') object = stage.cylinder(root, radius, length, center, finish, axis);
  else object = stage.ring(root, innerRadius, outerRadius, length, center, finish, axis);
  if (finish.transparent) {
   object.castShadow = false;
   object.receiveShadow = false;
  }
  parts.set(id, object);
  if (part.control) stage.register(part.control, object, part.actions);
 }
 const knob = parts.get('rack-knob');
 for (let i = 0; i < 48; i++) {
  const angle = TAU * i / 48, r = G.rack.knobRadius - .22;
  const tooth = stage.box(knob, [.82, .7, 6], [r * Math.cos(angle), r * Math.sin(angle), 0], m.black);
  tooth.rotation.z = angle;
 }
 stage.box(knob, [1.1, 8, .3], [0, 6, G.rack.knobLength / 2 + .16], m.white);
 const screw = initial.rigidBodies.find(part => part.id === 'lead-screw');
 // Recessed helical groove is a physical finish within the shared shaft radius.
 const thread = new class extends THREE.Curve {
  getPoint(t, vector = new THREE.Vector3()) {
   const angle = t * screw.length / G.rack.pitch * TAU;
   return vector.set((screw.radius - .08) * Math.cos(angle), (screw.radius - .08) * Math.sin(angle), (t - .5) * screw.length);
  }
 };
 stage.mesh(parts.get('lead-screw'), new THREE.TubeGeometry(thread, 1200, .09, 5), ink);
 for (const x of [-148, 148]) {
  for (const y of [30, 50]) stage.bolt(root, [x, y, 28.7], 3.5);
 }
 stage.box(root, [104, 12, 1], [3, -47, 20.5], m.white);
 hw.print(root, initial.engraving[1] + '   ·   θ ≈ 0°', [96, 10], [3,-47,21.04]);
 hw.print(root, 'mm', [11, 5], [-126, -26, 20.05], '#e9f3ee');
 for (const tube of initial.tubes) {
  const label = new THREE.Group();
  label.position.set(...tube.boreLabelAnchorMM);
  root.add(label);
  stage.box(label, [35, 1, 8], [0,.5,0], m.white);
  hw.print(label, tube.boreLabel, [33, 5], [0,-.04,0], '#21323b', 'y');
  const fill = stage.cylinder(root, tube.radiusMM, 1, [tube.xMM, tube.yMM, 0], column);
  handles.push({label, fill});
 }
 if (optical) {
  for (let i = 0; i < G.tube.x.length; i++) {
   const part = initial.rigidBodies.find(body => body.id === 'reticle-' + i + '-left');
   graduations(stage, root, state.form, part.size[0], part.center[0], 1);
   const opposite = initial.rigidBodies.find(body => body.id === 'reticle-' + i + '-right');
   // The graduations to the right of the slot provide a nearer parallax check.
   graduations(stage, root, state.form, opposite.size[0], opposite.center[0], -1);
  }
 } else {
  graduations(stage, root, state.form, G.scale.stick.width, G.scale.stick.x, 1);
 }
 const submergedScales = initial.rigidBodies.filter(part => part.calibration);
 // Submerged scale faces take on the tint of the liquid. This shows
 // the intersection in the scale's own plane, without rim parallax.
 const wetScaleMaterial = new THREE.MeshBasicMaterial({
  color: '#247f8c', transparent: true, opacity: .34, depthWrite: false, side: THREE.DoubleSide,
 });
 const wetScales = submergedScales.map(({center, size}) => {
  const mesh = stage.mesh(root, new THREE.PlaneGeometry(size[0], 1), wetScaleMaterial,
   [center[0], G.tube.y - .025, G.reservoir.floorZ]);
  mesh.rotation.x = Math.PI / 2;
  mesh.userData.ignoreRay = true;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 5;
  return mesh;
 });
 const surfaceMeshes = [false,true].map(immersed => {
  const mesh = stage.mesh(root, new THREE.ShapeGeometry(bathShape(immersed, submergedScales), 32), bathSurface);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.userData.ignoreRay = true;
  mesh.renderOrder = 3;
  return mesh;
 });
 const surfaceContact = new THREE.Group();
 root.add(surfaceContact);
 const waterline = transparent('#216b79', .52);
 const halfWidth = G.reservoir.innerWidth / 2, halfDepth = G.reservoir.innerDepth / 2;
 for (const side of [-1, 1]) {
  stage.box(surfaceContact, [G.reservoir.innerWidth, .08, .16], [0, side * (halfDepth - .05), 0], waterline);
  stage.box(surfaceContact, [.08, G.reservoir.innerDepth, .16], [side * (halfWidth - .05), 0, 0], waterline);
 }
 surfaceContact.traverse(object => {
  object.castShadow = false;
  object.receiveShadow = false;
  object.userData.ignoreRay = true;
  object.renderOrder = 4;
 });
 const bath = stage.box(root, [G.reservoir.innerWidth, G.reservoir.innerDepth, 1], [0,0,0], bathSide);
 bath.castShadow = false;
 bath.receiveShadow = false;
 bath.userData.ignoreRay = true;

 function render(view) {
  const geometry = capillaryGeometry(state);
  for (const part of geometry.rigidBodies) {
   if (part.motion) parts.get(part.id).position.set(...part.center);
  }
  knob.rotation.z = -TAU * state.rackMM / G.rack.pitch;
  parts.get('lead-screw').rotation.z = knob.rotation.z;
  const {surfaceZMM: top, floorZMM: bottom} = geometry.reservoir;
  const immersed = geometry.tubes[0].tipZMM < top;
  for (const [i, surface] of surfaceMeshes.entries()) {
   surface.visible = Boolean(i) === immersed;
   surface.position.z = top;
  }
  surfaceContact.position.z = top;
  for (const scale of wetScales) {
   scale.scale.y = top - bottom;
   scale.position.z = (top + bottom) / 2;
  }
  bath.position.z = (top + bottom) / 2;
  bath.scale.z = top - bottom;
  for (const [i, tube] of geometry.tubes.entries()) {
   const {fill, label} = handles[i];
   label.position.set(...tube.boreLabelAnchorMM);
   fill.visible = Boolean(tube.liquid);
   if (tube.liquid) {
    fill.scale.z = tube.liquidLengthMM;
    fill.position.z = tube.tipZMM + tube.liquidLengthMM / 2;
   }
  }
  stage.render(view);
 }

 function audit() {
  const geometry = auditCapillaryGeometry(state);
  const depths = geometry.tubes.map((tube, i) => {
   const {fill} = handles[i];
   const renderedMeniscusZMM = fill.visible ? fill.position.z + fill.scale.z / 2 : null;
   const excess = fill.visible ? Math.max(0, renderedMeniscusZMM - tube.topZMM) : 0;
   return {...tube, renderedMeniscusZMM, boreOverrunMM: excess};
  });
  return {
   ...geometry, tubes: depths,
   max_recorded_penetration: Math.max(0, ...depths.map(tube => tube.boreOverrunMM),
    -geometry.minimumTipFloorClearanceMM, -geometry.stopClearanceMM.lower, -geometry.stopClearanceMM.upper),
  };
 }
 return {...stage, render, audit};
}
