import {THREE, createStage, project} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {DIM, layout} from './geometry.js';

const TAU = 2 * Math.PI;

function dialTexture(stage, min, max, step, labelEvery, start, radiansPerUnit) {
 return stage.texture(1536, 1536, (ctx, canvas) => {
  const c = canvas.width / 2;
  const point = (radius, angle) => [c + radius * Math.sin(angle), c - radius * Math.cos(angle)];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = ctx.strokeStyle = '#17232a';
  ctx.font = '67px sans-serif';
  const count = Math.round((max - min) / step);
  for (let i = 0; i <= count; i++) {
   const label = i % labelEvery === 0;
   const angle = start + i * step * radiansPerUnit;
   ctx.lineWidth = label ? 7 : i % 5 === 0 ? 5 : 3;
   ctx.beginPath();
   ctx.moveTo(...point(label ? 612 : i % 5 === 0 ? 654 : 682, angle));
   ctx.lineTo(...point(728, angle));
   ctx.stroke();
   if (label) ctx.fillText(String(Number((min + i * step).toFixed(2))), ...point(524, angle));
  }
 });
}

function dial(stage, position, radius, axis, texture) {
 const group = new THREE.Group();
 group.position.set(...position);
 if (axis === 'y') group.rotation.x = Math.PI / 2;
 stage.root.add(group);
 const {materials: m} = stage;
 stage.cylinder(group, radius, .65, [0, 0, -.32], m.white);
 const scale = stage.panel(group, [radius * 2, radius * 2], [0, 0, .07], texture);
 if (scale) {
  scale.material.transparent = true;
  scale.material.depthWrite = false;
  scale.castShadow = false;
  scale.userData.ignoreRay = true;
 }
 const needle = new THREE.Group();
 group.add(needle);
 stage.box(needle, [.65, radius, .22], [0, radius * .40, .5], stage.mat('#ae3d2d', .25, .42));
 stage.cylinder(group, 2.1, .8, [0, 0, .72], m.black);
 return {
  group,
  update(angle, scaleAngle = 0) {
   needle.rotation.z = -angle;
   if (scale) scale.rotation.z = -scaleAngle;
  },
 };
}

function display(stage, position, size, axis, label, unit) {
 const texture = stage.texture(1024, 460, () => {});
 const face = stage.panel(stage.root, size, position, texture, axis);
 if (face) face.castShadow = false;
 let previous;
 return text => {
  if (!texture || previous === text) return;
  previous = text;
  const c = texture.canvas.getContext('2d');
  c.fillStyle = '#203831';
  c.fillRect(0, 0, 1024, 460);
  c.fillStyle = '#c5d8ae';
  c.fillRect(38, 40, 948, 380);
  c.fillStyle = '#1e3027';
  c.textBaseline = 'middle';
  c.font = '56px sans-serif';
  c.fillText(label, 74, 113);
  c.font = '195px monospace';
  c.fillText(text, 75, 273);
  c.font = '69px sans-serif';
  c.textAlign = 'right';
  c.fillText(unit, 946, 285);
  c.textAlign = 'left';
  texture.texture.needsUpdate = true;
 };
}

export function makeThermalRenderer(canvas, state, renderSize) {
 const stage = createStage(canvas, {renderSize});
 const {root, materials: m} = stage;
 const hw = hardware(stage);
 const p = layout(state.sample.referenceLengthMm);
 const mechanical = state.instrument === 'mechanical';
 const material = {...m, liquid: stage.mat('#958144'), blue: stage.mat(mechanical ? '#2e536b' : '#35666b', .4)};
 const parts = new Map();
 stage.box(root, [1000, 450, 22], [30, 45, -11], m.bench);

 for (const part of state.geometry) {
  const {id, shape, centre, axis, length, radius, innerRadius, outerRadius, size} = part;
  const finish = material[part.material];
  let object;
  if (shape === 'box') object = stage.box(root, size, centre, finish);
  else if (shape === 'cylinder') object = stage.cylinder(root, radius, length, centre, finish, axis);
  else if (shape === 'ring') {
   object = stage.ring(root, innerRadius, outerRadius, length, centre, finish, axis);
   if (axis === 'y') object.geometry.rotateX(Math.PI / 2);
  }
  else object = stage.mesh(root, new THREE.SphereGeometry(radius, 32, 24), finish, centre);
  parts.set(id, {object, length});
  if (part.actions) stage.register(id, object, part.actions);
 }
 // Knurling remains part of the physical hit surface and rotates with each control.
 for (const [id, radius, axis, count, depth] of [['target',16,'z',44,8],['zero',35,'y',64,3]]) {
  const object = parts.get(id).object;
  for (let i = 0; i < count; i++) {
   const angle = TAU * i / count;
   const x = (radius - .26) * Math.cos(angle), v = (radius - .26) * Math.sin(angle);
   const ridge = stage.box(object, axis === 'z' ? [1, 1.1, depth] : [1, depth, 1.1],
    axis === 'z' ? [x,v,0] : [x,0,v], m.black);
   if (axis === 'z') ridge.rotation.z = angle;
   else ridge.rotation.y = -angle;
  }
 }
 stage.box(parts.get('target').object, [1.05, 12, .45], [0, 8, 6.25], m.white);
 for (const x of [-1, 1].map(sign => p.centreX + sign * (DIM.bathHalfLength - 13))) {
  stage.ring(root, DIM.bathOuterRadius, DIM.bathOuterRadius + 1.2, 8, [x, DIM.sampleY, DIM.sampleZ], m.steel, 'x');
 }
 for (const x of [DIM.anchorX - 15, p.referenceEndX + 27]) {
  for (const y of [81, 111]) stage.bolt(root, [x, y, 30], 3.2);
 }
 hw.cable(root, [[p.centreX,96,112],[p.centreX+20,78,120],[p.centreX+43,39,90],[p.centreX+47,32,57]], m.rubber, 1.6);
 const plate = [DIM.anchorX + 103, 85, 30.5];
 stage.box(root, [133, 18, 1], plate, m.white);
 hw.print(root, state.engraving.length, [87, 12], [plate[0], plate[1], 31.04], '#17262b');
 hw.print(root, 'I / O', [19, 7], [p.powerPivot[0], p.powerPivot[1] + 16, 60.08], '#e6eee6');
 hw.print(root, 'SET °C', [32, 7], [p.targetPivot[0], p.targetPivot[1] - 22, 60.08], '#e6eee6');
 for (const t of state.engraving.targetTicks) {
  const angle = TAU * DIM.targetTravelTurns * (t.position01 - .5);
  const x = p.targetPivot[0] + 23 * Math.sin(angle), y = p.targetPivot[1] + 23 * Math.cos(angle);
  hw.print(root, String(Math.round(t.temperatureC)), [8, 5.5], [x, y, 60.09], '#e6eee6');
 }
 const gaugeFace = [p.gaugeFace[0], 71.75, p.gaugeFace[2]];
 const tFace = [p.thermometerFace[0], p.thermometerFace[1], 68.16];
 const dialGauge = mechanical ? dial(stage, gaugeFace, 29.8, 'y',
  dialTexture(stage, DIM.gaugeMinMm, DIM.gaugeMaxMm, .01, 50, DIM.gaugeStartAngleRad, TAU / DIM.gaugeMmPerTurn)) : null;
 const dialTemperature = mechanical ? dial(stage, tFace, 27.8, 'z',
  dialTexture(stage, 0, 100, 1, 10, -3 * Math.PI / 4, 1.5 * Math.PI / 100)) : null;
 const updateGauge = mechanical ? null : display(stage, gaugeFace, [49, 22], 'y', 'DISPLACEMENT', 'mm');
 const updateTemperature = mechanical ? null : display(stage, tFace, [62, 29], 'z', 'TEMP', '°C');
 if (mechanical) {
  hw.print(dialGauge.group, 'mm', [10, 6], [0, -9.5, .11]);
  hw.print(dialTemperature.group, '°C', [10, 6], [0, -9.5, .11]);
 }
 const lamp = stage.cylinder(root, 2.9, 1.2, [p.centreX - 48, -21, 60.8], stage.mat('#5b302c'));
 lamp.material.emissive = new THREE.Color('#b01f13');

 function render(view) {
  for (const part of state.geometry) {
   if (part.fixed) continue;
   const {object, length} = parts.get(part.id);
   object.position.set(...part.centre);
   if (part.id === 'target') object.rotation.z = -part.angleRad;
   if (part.id === 'zero') object.rotation.y = part.angleRad;
   if (part.id === 'rod' || part.id === 'probe-stem') object.scale.x = part.length / length;
   if (part.id === 'power') object.material = material[part.material];
  }
  // Thermal dilation also changes the rod, whose left clamp remains fixed.
  const rod = state.geometry.find(part => part.id === 'rod');
  parts.get('rod').object.position.set(...rod.centre);
  parts.get('rod').object.scale.x = rod.length / parts.get('rod').length;
  lamp.material.emissiveIntensity = state.readout.heaterOn ? 1.5 : .01;
  if (mechanical) {
   dialGauge.update(state.readout.gauge.needleAngleRad, state.readout.gauge.scaleRotationRad);
   dialTemperature.update(state.readout.thermometer.pointerAngleRad);
  } else {
   updateGauge(state.readout.gauge.digitalText);
   updateTemperature(state.readout.thermometer.digitalText);
  }
  stage.render(view);
 }

 function audit() {
  const end = state.sample.end[0];
  const tip = state.probe.tipX;
  const {object, length} = parts.get('rod');
  return {
   max_recorded_penetration: Math.max(0, end - tip),
   renderedRodEndMM: object.position.x + object.scale.x * length / 2,
   probeTipMM: parts.get('probe-ball').object.position.x - DIM.probeBallRadius,
   contactGapMM: Math.max(0, tip - end),
   guideClearanceMM: .15,
  };
 }
 function controlPoint(id, view) {
  if (id !== 'zero') return stage.controlPoint(id, view);
  const [cx, cy, cz] = p.zeroPivot;
  const radius = (DIM.bezelInnerRadius + DIM.bezelOuterRadius) / 2;
  for (let i = 0; i < 48; i++) {
   const angle = TAU * i / 48;
   const {x, y} = project(view, [cx + radius * Math.cos(angle), cy - DIM.bezelDepth / 2,
    cz + radius * Math.sin(angle)]);
   if (x >= 0 && x <= 1 && y >= 0 && y <= 1 && stage.hit(x, y, 'turn')?.id === id) return {x, y};
  }
  return null;
 }
 return {...stage, render, audit, controlPoint};
}
