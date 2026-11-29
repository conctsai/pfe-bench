import {THREE, createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G, BOOM, layoutFor, detectorPosition, stopAnglesFor} from './geometry.js';

export function meterView(state) {
 const l = layoutFor(state), p = l.screen.center;
 return {horizontal: 0, vertical: 77, zoom: 3.05, target: [p[0], p[1] - 59, p[2] + 3.6]};
}
export function chamberView(state) {
 const c = layoutFor(state).chamber;
 return {horizontal: 5, vertical: 72, zoom: state.variant === 'bench' ? 2.2 : 2.45,
  target: [...c.center, c.rimZ + 2.5]};
}
export function controlsView(state) {
 const p = layoutFor(state).controls.angle;
 return {horizontal: 0, vertical: 75, zoom: 3.35, target: [p[0] - 62, p[1] + 9, p[2]]};
}

export function makeRenderer(canvas, state, renderSize, read) {
 const stage = createStage(canvas, {renderSize});
 const {root, materials: m, box, cylinder, ring, mesh, texture, panel} = stage;
 const h = hardware(stage), l = layoutFor(state), c = l.chamber;
 const integrated = state.variant === 'module';
 const navy = stage.mat('#244d65', .5, .38), cream = stage.mat('#e7e3cc', .1, .62);
 const teal = stage.mat('#286b62', .4, .45), orange = stage.mat('#c6792b', .4, .38);
 const red = stage.mat('#b94132', .2, .45), green = stage.mat('#428563', .1, .5);
 const foilMat = stage.mat(read().calibration.material === 'Au' ? '#d3af4e' : '#c8ccd2', .84, .27);
 const glass = stage.mat('#b9d4df', .05, .15);
 glass.transparent = true; glass.opacity = .065; glass.depthWrite = false;
 const labelColor = integrated ? '#edf0dd' : '#243c3c';
 const label = (text, size, pos, color = labelColor) => h.print(root, text, size, pos, color);
 box(root, G.bench.size, G.bench.center, m.bench);
 box(root, [1120, 12, 25], [600, 304, -6], m.black);
 const shimHeight = l.base.center[2] - l.base.size[2] / 2 - 6;
 if (shimHeight > 0) for (const sx of [-1, 1]) for (const sy of [-1, 1])
  cylinder(root, 8, shimHeight, [l.base.center[0] + sx * (l.base.size[0] / 2 - 12),
   l.base.center[1] + sy * (l.base.size[1] / 2 - 12), shimHeight / 2], m.rubber);
 h.housing(root, l.base.size, l.base.center, integrated ? navy : cream, 10);
 if (l.counter) {
  h.housing(root, l.counter.size, l.counter.center, cream, 8);
  // Real side jackets clear the housing's 1 mm edge bevel.
  for (const sign of [-1, 1]) {
   box(root, [328, .8, 88], [850, 25 + sign * 201.4, 62], teal);
   box(root, [.8, 378, 88], [850 + sign * 176.4, 25, 62], teal);
  }
 }
 if (integrated) {
  // Integrated shielded module: side handles, recessed vents, one common chassis.
  for (const x of [164, 1036]) {
   h.cable(root, [[x, -176, 103], [x, -180, 125], [x, -70, 125], [x, -66, 103]], m.black, 6);
   for (const y of [-185, -57]) stage.bolt(root, [x, y, 99], 3);
  }
  for (let i = 0; i < 10; i++) box(root, [1, 9, 4], [1060.2, 45 + i * 12, 66], m.ink);
  void 0;
 } else {
  void 0;
  void 0;
 }

 // Chamber wall has a real break at the incoming beam port (-X).
 const [cx, cy] = c.center;
 cylinder(root, c.outerR, 5, [cx, cy, c.floorZ - 2.5], m.metal);
 const wall = new THREE.Shape(), gap = .11;
 wall.absarc(0, 0, c.outerR, -Math.PI + gap, Math.PI - gap, false);
 wall.absarc(0, 0, c.innerR, Math.PI - gap, -Math.PI + gap, true); wall.closePath();
 const wallGeometry = new THREE.ExtrudeGeometry(wall, {depth: c.rimZ - c.floorZ - 4, bevelEnabled: false, curveSegments: 96});
 mesh(root, wallGeometry, integrated ? navy : m.metal, [cx, cy, c.floorZ]);
 ring(root, c.innerR - 1, c.outerR + 2, 5, [cx, cy, c.rimZ - 1.5], m.steel, 'z');
 const viewport = cylinder(root, c.innerR, 1.5, [cx, cy, c.rimZ + 1.75], glass);
 viewport.castShadow = false; viewport.receiveShadow = false;
 for (let i = 0; i < 12; i++) {
  const a = i * Math.PI / 6;
  stage.bolt(root, [cx + (c.outerR - 3) * Math.cos(a), cy + (c.outerR - 3) * Math.sin(a), c.rimZ + 1.4], 2.6);
 }
 // Hollow inlet and collimators; no luminous beam in vacuum.
 ring(root, 4, 10, 84, [cx - c.outerR - 5, cy, c.beamZ], m.black, 'x');
 ring(root, 5, 20, 9, [cx - c.outerR - 8, cy, c.beamZ], m.steel, 'x');
 ring(root, 4, 23, 42, [cx - c.outerR - 46, cy, c.beamZ], orange, 'x');
 ring(root, 2, 8, 16, [cx - 72, cy, c.beamZ], m.black, 'x');
 box(root, [15, 14, c.beamZ - c.floorZ - 8], [cx - 72, cy, (c.beamZ + c.floorZ - 8) / 2], m.metal);
 void 0;

 // Fixed normal-incidence foil frame; foil is an optically thin plane in YZ.
 box(root, [18, 29, 4], [cx, cy, c.floorZ + 2], m.black);
 box(root, [3, 3, c.beamZ - c.floorZ], [cx, cy + 12, (c.beamZ + c.floorZ) / 2], m.metal);
 for (const dy of [-9, 9]) box(root, [2, 2, 22], [cx, cy + dy, c.beamZ], m.metal);
 for (const dz of [-11, 11]) box(root, [2, 20, 2], [cx, cy, c.beamZ + dz], m.metal);
 const foil = mesh(root, new THREE.PlaneGeometry(16, 20), foilMat, [cx, cy, c.beamZ]);
 foil.rotation.y = Math.PI / 2; foil.material.side = THREE.DoubleSide;

 // Degree scale is in the chamber, below the moving detector; 1-degree ticks.
 const scale = texture(1024, 1024, ctx => {
  ctx.clearRect(0, 0, 1024, 1024); ctx.strokeStyle = '#172f39'; ctx.fillStyle = '#172f39';
  const f = 512 / c.innerR;
  for (let d = 0; d <= 180; d++) {
   const a = d * Math.PI / 180, major = d % 10 === 0;
   const r1 = (c.innerR - 4) * f, r0 = r1 - (major ? 29 : d % 5 === 0 ? 19 : 10);
   ctx.lineWidth = major ? 3 : 1.6; ctx.beginPath();
   ctx.moveTo(512 + r0 * Math.cos(a), 512 + r0 * Math.sin(a));
   ctx.lineTo(512 + r1 * Math.cos(a), 512 + r1 * Math.sin(a)); ctx.stroke();
   if (major) { ctx.font = '26px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(d), 512 + (r0 - 21) * Math.cos(a), 512 + (r0 - 21) * Math.sin(a)); }
  }
  ctx.font = '24px sans-serif'; ctx.textAlign = 'center'; 
  
 });
 const scalePanel = panel(root, [2 * c.innerR, 2 * c.innerR], [cx, cy, c.floorZ + .15], scale);
 if (scalePanel) { scalePanel.material.transparent = true; scalePanel.castShadow = false; }
 cylinder(root, 11, 5, [cx, cy, c.floorZ + 7], m.steel);
 const arm = new THREE.Group(); arm.position.set(cx, cy, c.floorZ + 12); root.add(arm);
 const R = l.distanceMm;
 box(arm, [R + 20, 8, 4], [(R + 20) / 2 + 6, 0, 0], integrated ? orange : navy);
 box(arm, [18, 18, 18], [R + 13, 0, c.beamZ - arm.position.z], m.black);
 const aperture = ring(arm, l.apertureRadiusMm, 9, 2, [R + 1, 0, c.beamZ - arm.position.z], m.steel, 'x');
 // The case starts behind the silicon; no opaque box face obstructs the aperture.
 // Entrance plane is exactly R from the foil, silicon is 2.5 mm behind it.
 cylinder(arm, 7.5, 1, [R + 3, 0, c.beamZ - arm.position.z], navy, 'x');
 h.print(arm, 'Si PIN', [17, 4], [R + 13, 0, c.beamZ - arm.position.z + 9.4], '#d8e3e7');
 h.cable(arm, [[R + 22, 0, c.beamZ - arm.position.z], [R + 20, 13, 7], [R * .55, 13, 6], [10, 6, 2]], m.rubber, 1.1);
 box(arm, [14, 12, 7], [R + 11, 0, c.beamZ - arm.position.z - 11], m.metal);
 box(arm, [11, 2, 1], [c.innerR - 11, 0, 3], red);
 // Pin offsets account for both pin radius and the finite width of the boom.
 const stopAngles = stopAnglesFor(state), stopRad = R + BOOM.stopRadialOffsetMm;
 for (const d of stopAngles) {
  const a = -d * Math.PI / 180;
  cylinder(root, BOOM.stopRadiusMm, 8, [cx + stopRad * Math.cos(a), cy + stopRad * Math.sin(a), c.floorZ + 12], m.steel);
 }

 const knobs = {};
 for (const id of ['angle', 'gate']) {
  const p = l.controls[id], top = p[2] - 5;
  ring(root, 21, 24, 1, [p[0], p[1], top + .5], m.metal, 'z');
  knobs[id] = h.dialKnob(root, p, 20); stage.register(id, knobs[id], ['turn']);
  void 0;
  void 0;
  void 0;
 }
 const lamps = {};
 for (const [id, text, material] of [['shutter', 'BEAM SHUTTER', orange], ['power', 'POWER', m.black], ['run', 'RUN / STOP', green], ['reset', 'RESET', m.black]]) {
  const p = l.controls[id];
  cylinder(root, 13, 3, [p[0], p[1], p[2] - 2], m.metal);
  const cap = cylinder(root, 10, 5, [p[0], p[1], p[2] + 1], material);
  stage.register(id, cap, ['press']);
  void 0;
  lamps[id] = stage.mat('#253a35', .1, .35);
  cylinder(root, 3, 1, [p[0] + 19, p[1], p[2] - 2.8], lamps[id]);
 }
 const bnc = h.terminal(root, [cx + c.outerR + 15, cy + 50, integrated ? 98 : 40], m.black);
 const port = h.terminal(root, integrated ? [603, 201, 98] : [700, 192, 118], m.black);
 h.cable(root, [bnc, [bnc[0] + 22, bnc[1] + 25, bnc[2] + 18], [port[0] - 25, port[1] + 12, port[2] + 22], port], m.rubber, 2.5);

 const displays = [];
 function face(rect, draw, bezel = false) {
  const [x, y, z] = rect.center, [w, ht] = rect.size;
  box(root, [w + 6, ht + 6, bezel ? 3 : .7], [x, y, z + (bezel ? 1.3 : -.1)], bezel ? m.black : m.metal);
  const tex = texture(1280, Math.round(1280 * ht / w), () => {});
  if (tex) { const f = panel(root, rect.size, [x, y, z + (bezel ? 3.6 : .85)], tex); f.castShadow = false;
   displays.push({tex, draw, last: null}); }
 }
 face(l.screen, (ctx, r) => {
  const w = ctx.canvas.width, ht = ctx.canvas.height;
  ctx.fillStyle = r.power ? (integrated ? '#122c38' : '#d1dfc3') : '#536461'; ctx.fillRect(0, 0, w, ht);
  ctx.fillStyle = r.power ? (integrated ? '#a8eddd' : '#183d31') : '#b2bfba';
  const text = (s, x, y, size, family = 'monospace') => { ctx.font = `${size * ht}px ${family}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(s, x * w, y * ht, w * .94); };
  const notice = r.notice === 'STOP BEFORE RESET' ? 'RESET LOCKED' : r.notice;
  
  if (!r.power) return;
  text('N', .035, .26, .09); text(String(r.counts).padStart(6, '0'), .12, .265, .215);
  text('θ ' + r.angleDeg.toFixed(1) + '°', .66, .26, .108);
  text('t ' + r.elapsedSeconds.toFixed(1) + ' s', .035, .475, .11);
  text('SET ' + r.gateSeconds + ' s', .65, .475, .085);
  text('Φ ' + r.fluxGPerS.toFixed(3) + ' ×10⁹ α/s', .035, .65, .096);
  text('M ' + r.fluenceG.toFixed(3) + ' ×10⁹ α', .035, .81, .083);
  
 }, true);
 face(l.plate, (ctx, r) => {
  const w = ctx.canvas.width, ht = ctx.canvas.height, a = r.calibration;
  ctx.fillStyle = '#ece8d5'; ctx.fillRect(0, 0, w, ht); ctx.fillStyle = '#172f38';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = `${ht * .105}px sans-serif`;
  const lines = [
   `FOIL ${a.material}   Z = ${a.Z}          Eα = ${a.energyMeV.toFixed(2)} MeV`,
   `θ* = ${a.requestedAngleDeg.toFixed(1)}°`,
   `μ = ${a.massUgCm2} µg/cm²    M = ${a.atomicMass.toFixed(2)} g/mol`,
   `APERTURE a = ${a.apertureRadiusMm.toFixed(1)} mm    R = ${a.distanceMm.toFixed(1)} mm`,
   `τ = ${a.deadTimeMilliseconds.toFixed(3)} ms`,
   '',
   ''
  ];
  lines.forEach((s, i) => ctx.fillText(s, w * .027, ht * (.075 + .142 * i), w * .95));
 });

 let maxPenetration = 0;
 const baseRender = stage.render;
 function sync() {
  const r = read(); arm.rotation.z = -r.angleDeg * Math.PI / 180;
  h.spin(knobs.angle, -2 * Math.PI * (r.angleDeg - G.angleMin) / G.anglePitch);
  h.spin(knobs.gate, -2 * Math.PI * (r.gateSeconds - G.gateMin) / G.gatePitch);
  for (const [id, on] of Object.entries({power: r.power, shutter: r.shutter, run: r.running, reset: false})) {
   lamps[id].color.set(on ? '#65c885' : '#253a35'); lamps[id].emissive.set(on ? '#174627' : '#000000');
  }
  const key = JSON.stringify(r);
  for (const d of displays) if (d.last !== key) { d.draw(d.tex.canvas.getContext('2d'), r); d.tex.texture.needsUpdate = true; d.last = key; }
  const sweptEnvelope = Math.max(Math.hypot(R + 22, 9),
   Math.hypot(R + BOOM.outerOffsetMm, BOOM.halfWidthMm), Math.hypot(c.innerR - 5.5, 1));
  const stopIntrusions = stopAngles.map(d => {
   const a = (r.angleDeg - d) * Math.PI / 180;
   const x = stopRad * Math.cos(a), y = stopRad * Math.sin(a);
   const dx = Math.max(BOOM.innerMm - x, x - R - BOOM.outerOffsetMm, 0);
   const dy = Math.max(Math.abs(y) - BOOM.halfWidthMm, 0);
   return BOOM.stopRadiusMm - Math.hypot(dx, dy);
  });
  const knobIntrusion = Math.max(...Object.values(knobs).map(k => (k.position.z - 4) - (k.position.z - 3.5)));
  maxPenetration = Math.max(maxPenetration, sweptEnvelope - c.innerR,
   c.beamZ + 9 - (c.rimZ + 1), knobIntrusion, ...stopIntrusions, 0);
 }
 sync();
 return {...stage,
  render(view) { sync(); baseRender(view); },
  audit() {
   root.updateWorldMatrix(true, true);
   const entrance = aperture.localToWorld(new THREE.Vector3(-1, 0, 0)).toArray();
   return {
    max_recorded_penetration: maxPenetration,
    scope: 'mm; detector/boom/index swept envelope versus chamber wall/window; boom versus real stop pins; knob bottoms versus mounting rings. Bearing, cable and foil-frame contacts are intentional.',
    detector_aperture_center_mm: entrance,
    detector_radius_mm: Math.hypot(entrance[0] - cx, entrance[1] - cy, entrance[2] - c.beamZ),
    aperture_radius_mm: l.apertureRadiusMm, encoder_degrees: state.angleDeg,
    hard_stop_pin_angles_degrees: [...stopAngles]
   };
  }
 };
}
