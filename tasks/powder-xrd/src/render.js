import {THREE, createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G, KNOBS, BUTTONS} from './geometry.js';
import {buildSpecimenMount} from './specimen-mount.js';
import {OPTICS} from './transport-geometry.js';
import {rectangularAperture} from './aperture-hardware.js';

const layout = s => G.layouts[s.variant];
const close = (target, zoom, vertical = 76, horizontal = 0) => ({target: [...target], zoom, vertical, horizontal});
export const screenView = s => close(layout(s).screen.center, 2.35);
export const controlsView = s => close([layout(s).screen.center[0], -119, layout(s).screen.center[2]], 2.55, 80);
export const ringView = s => close([layout(s).ring.center[0], 42, layout(s).ring.beamZ], 2.0, 54, -10);
export const constantsView = s => close(layout(s).plaque.center, 3.0, 82);
export const seatingView = s => close([layout(s).ring.center[0], layout(s).ring.center[1], layout(s).ring.beamZ - 10], 25, 35, 0);
export const supportView = s => close([layout(s).ring.center[0], layout(s).ring.center[1] - 26, layout(s).ring.beamZ - 16], 8, 28, 0);
export const stockView = s => close([layout(s).ring.center[0], layout(s).ring.center[1], layout(s).ring.beamZ + 23], 7, 25, 15);
export const apertureView = s => close([layout(s).ring.center[0] + layout(s).ring.radius*Math.cos(92*Math.PI/180),
 layout(s).ring.center[1] + layout(s).ring.radius*Math.sin(92*Math.PI/180), layout(s).ring.beamZ], 30, 10, 2);

export function makeRenderer(canvas, state, renderSize, read) {
 const stage = createStage(canvas, {renderSize});
 const {root, materials: m, box, cylinder, ring, texture, panel} = stage;
 const h = hardware(stage), L = layout(state), compact = state.variant === 'module';
 const cream = stage.mat('#e5e2d7', .12, .63), teal = stage.mat('#256e73', .5, .36);
 const navy = stage.mat('#354c69', .5, .38), copper = stage.mat('#b48147', .7, .35);
 const amber = stage.mat('#dcb641', .2, .6), red = stage.mat('#ba453e', .15, .45);
 const green = stage.mat('#4b8b6a', .2, .45), powder = stage.mat('#f4eada', .0, .95);
 const guard = stage.mat(compact ? '#85bec0' : '#b6c8d4', .05, .14);
 guard.transparent = true; guard.opacity = .12; guard.depthWrite = false;
 const glass = stage.mat('#e6f3e9', .05, .2); glass.transparent = true; glass.opacity = .32; glass.depthWrite = false;
 const label = (text, size, pos, color = '#293b47') => h.print(root, text, size, pos, color);
 box(root, G.bench.size, G.bench.center, m.bench);
 box(root, [1200, 12, 26], [600, 324, -9], m.black);
 const enclosure = (obj, mat) => h.housing(root, obj.size, obj.center, mat, 8);
 if (compact) {
  enclosure(L.housing, teal);
  box(root, [987, 507, 2], [630, 20, 132], cream);
  // Recessed carry handles and ventilation make the module structurally distinct.
  for (const x of [142, 1118]) {
   box(root, [12, 105, 20], [x, -60, 87], m.black);
   for (const y of [-98, -22]) box(root, [18, 10, 32], [x, y, 87], m.metal);
  }
  box(root, [7, 455, 8], [653, 24, 137], teal);
  label('PX-2M  /  COMPACT POWDER DIFFRACTOMETER', [338, 12], [901, 261, 134]);
 } else {
  enclosure(L.chamber, navy); enclosure(L.console, navy);
  box(root, [581, 481, 2], [395, 20, 82], cream);
  box(root, [421, 461, 2], [920, 15, 110], cream);
  h.cable(root, [[677, 128, 48], [715, 130, 38], [728, 132, 55]], m.rubber, 5);
  h.cable(root, [[675, 185, 48], [715, 209, 26], [727, 188, 50]], m.rubber, 4);
  label('PX-2B  /  SCANNING COUNTER', [321, 11], [920, 240, 112]);
 }
 for (let i = 0; i < 12; i++) box(root, [2, 14, 3], [compact ? 1130.5 : 1135.5, -48 + i * 15, 62], m.ink);

 const [cx, cy, cz] = L.ring.center, R = L.ring.radius, O = L.ring.outer, bz = L.ring.beamZ;
 cylinder(root, O, 10, [cx, cy, cz], m.black);
 ring(root, R - 15, O, 4, [cx, cy, cz + 7], m.metal, 'z');
 cylinder(root, R - 20, 3, [cx, cy, cz + 7], compact ? teal : navy);
 const scale = texture(1024, 1024, c => {
  c.clearRect(0, 0, 1024, 1024); c.strokeStyle = '#273747'; c.fillStyle = '#273747';
  for (let i = 0; i < 360; i++) {
   const a = -i * Math.PI / 180, major = i % 10 === 0;
   const r0 = major ? 449 : 466, r1 = 486;
   c.lineWidth = major ? 3 : 1.4; c.beginPath();
   c.moveTo(512 + r0 * Math.cos(a), 512 + r0 * Math.sin(a));
   c.lineTo(512 + r1 * Math.cos(a), 512 + r1 * Math.sin(a)); c.stroke();
   if (major) { c.font = '23px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(String(i), 512 + 421 * Math.cos(a), 512 + 421 * Math.sin(a)); }
  }
 });
 const sp = panel(root, [2 * O, 2 * O], [cx, cy, cz + 9.1], scale);
 if (sp) { sp.material.transparent = true; sp.material.depthWrite = false; sp.castShadow = false; sp.userData.ignoreRay = true; }
 // Fixed source and receiving slit in a true horizontal 2theta geometry.
 cylinder(root, 28, 90, [cx - R - 6, cy, bz], copper, 'x');
 for (let i = 0; i < 7; i++) ring(root, 27, 32, 2, [cx - R - 40 + i * 9, cy, bz], m.black, 'x');
 box(root, [24, 64, 61], [cx - R + 37, cy, bz], m.black);
 rectangularAperture(stage, root, {name:'source-exit-housing', position:[cx-R+42.5,cy,bz],
  width:6, height:6, outerWidth:18, outerHeight:24, thickness:47, material:m.metal});
 rectangularAperture(stage, root, {name:'incident-aperture', position:[cx-R+89.5,cy,bz],
  width:OPTICS.beam.widthMm, height:OPTICS.beam.heightMm, outerWidth:10, outerHeight:13, thickness:.2, material:m.ink});
 for (const dx of [-R - 37, -R + 23]) box(root, [12, 32, bz - cz - 20], [cx + dx, cy, (bz + cz) / 2 - 7], navy);
 label('Cu Kα1', [67, 13], [cx - R - 9, cy - 12, bz + 30]);
 label('0.50 × 1 mm', [38, 5], [cx-R+66, cy, bz+12.1]);
 label('MONOCHROMATOR', [103, 9], [cx - R + 55, cy - 44, cz + 11], '#e2dfcc');

 const arm = new THREE.Group(); arm.name = 'detector-arm'; root.add(arm); arm.position.set(cx, cy, cz + 20);
 // The arm root overlaps the 29 mm hub by 3 mm; this is an intentional rigid joint.
 box(arm, [R - 7, 17, 12], [(R + 45) / 2, 0, 0], compact ? copper : teal).name = 'arm-member';
 cylinder(arm, 29, 13, [0, 0, 0], m.metal).name = 'arm-hub';
 const detectorZ = bz - cz - 20;
 box(arm, [18, 18, 18], [R + 10, 0, detectorZ], navy).name = 'detector-centre';
 rectangularAperture(stage, arm, {name:'receiver-aperture', position:[R,0,detectorZ],
  width:OPTICS.aperture.widthMm, height:OPTICS.aperture.heightMm, outerWidth:10, outerHeight:10,
  thickness:.3, flare:1, material:copper});
 for (const y of [-4,4]) box(arm,[.7,1,4],[R+.65,y,detectorZ],m.metal).name='receiver-fastener-'+y;
 box(arm,[8,6,detectorZ-15],[R+10,0,(detectorZ-3)/2],navy).name='detector-support';
 box(arm, [18, 3, 1], [O - 12, 0, -8], red);
 h.print(arm, 'DETECTOR', [17, 3], [R+10, 3, detectorZ+9.1], '#ecf0ef');
 h.print(arm, '0.30 × 1 mm', [17, 3], [R+10, -3, detectorZ+9.1], '#ecf0ef');
 for (const theta of [20, 100]) {
  const a = theta * Math.PI / 180;
  cylinder(root, 4, 12, [cx + (O - 6) * Math.cos(a), cy + (O - 6) * Math.sin(a), cz + 15], red);
 }
 // Real socket, hollow capillary and rim-supported changer. FCC's local -d
 // becomes the frozen world +d after the original pi sample index.
 const carousel = buildSpecimenMount(stage, L, state.specimenMount.fccLocalX,
  {copper, glass, powder, amber});
 label('Si   /   FCC', [81, 11], [cx, cy - 87, cz + 12], '#ede7d3');
 label('CAPILLARY  •  2θ', [110, 13], [cx + 31, cy - 123, cz + 12], '#ece6d9');
 // Lead-glass enclosure shown as a teaching cutaway: lid omitted, walls are real surfaces.
 const fw = compact ? 447 : 556, fh = compact ? 354 : 432;
 const guardBottom = cz+10, guardTop = bz+74, guardHeight = guardTop-guardBottom, guardZ = (guardTop+guardBottom)/2;
 for (const dx of [-fw / 2, fw / 2]) {
  box(root, [3, fh, guardHeight], [cx + dx, cy + 8, guardZ], guard);
  for (const dy of [-fh / 2, fh / 2]) box(root, [7, 7, guardHeight+6], [cx + dx, cy + 8 + dy, guardZ], compact ? teal : navy);
 }
 box(root, [fw, 3, guardHeight], [cx, cy + 8 + fh / 2, guardZ], guard).name='shield-back';
 for (const dy of [-fh / 2, fh / 2]) box(root, [fw, 6, 6], [cx, cy + 8 + dy, guardTop+3], m.metal).name='shield-upper-rail-'+dy;
 label('SHIELD LOCKED  /  CUTAWAY', [237, 9], [cx, cy + 8 - fh / 2 - 12, cz + 11]);

 const plate = texture(1230, 147, c => {
  c.fillStyle = '#eee7cb'; c.fillRect(0, 0, 1230, 147); c.fillStyle = '#202f3b'; c.textAlign = 'left';
  c.font = 'bold 31px sans-serif'; c.fillText('Cu Kα1  λ = 0.15406 nm     |     Si  a = 0.54310 nm', 19, 36);
  c.font = '27px sans-serif'; c.fillText('Si: 111  28.442°    220  47.302°    311  56.121°', 19, 72);
  c.fillText(`R ${R} mm | QZ tube: OD 0.50 × L 80 mm`, 19, 106);
 });
 box(root, [...L.plaque.size, 1.6], [L.plaque.center[0], L.plaque.center[1], L.plaque.center[2]], copper);
 panel(root, L.plaque.size, [L.plaque.center[0], L.plaque.center[1], L.plaque.center[2] + 1], plate);
 const knobs = {};
 const titles = {start: 'START  2θ', end: 'END  2θ', cursor: 'CURSOR', zero: 'ZERO TRIM', dwell: 'DWELL'};
 const pitches = {start: '2° / rev', end: '2° / rev', cursor: '20 ch / rev', zero: '0.10° / rev', dwell: '1 step / rev'};
 for (const id of KNOBS) {
  const p = L.controls[id]; ring(root, 18, 22, 1.2, [p[0], p[1], p[2] - 4.2], m.metal, 'z');
  knobs[id] = h.dialKnob(root, p, 17); stage.register(id, knobs[id], ['turn']);
  label(titles[id], [63, 9], [p[0], p[1] + 31, p[2] - 3.1]);
  label(pitches[id], [63, 8], [p[0], p[1] - 32, p[2] - 3.1]);
 }
 for (const id of BUTTONS) {
  const p = L.controls[id]; cylinder(root, 16, 2, [p[0], p[1], p[2] - 2], m.metal);
  const cap = cylinder(root, 12, 5, p, id === 'run' ? green : id === 'power' ? red : navy);
  stage.register(id, cap, ['press']);
  label({power: 'TUBE ON / OFF', sample: 'Si ↔ UNKNOWN', run: 'SCAN / STOP'}[id], [104, 10], [p[0], p[1] - 28, p[2] - 1]);
 }
 const lamp = stage.mat('#44392d', .05, .35);
 cylinder(root, 4, 2, [L.controls.power[0] + 28, L.controls.power[1], L.controls.power[2]], lamp);
 label('DANGER  •  X-RAY   |   SEALED SAMPLE CHANGER', [362, 9], [L.screen.center[0], -223, L.screen.center[2] + 1]);

 const [sx, sy, sz] = L.screen.center;
 box(root, [L.screen.size[0] + 10, L.screen.size[1] + 10, 2], [sx, sy, sz + .4], m.black);
 const screen = texture(1152, 768, () => {});
 const sf = panel(root, L.screen.size, [sx, sy, sz + 1.5], screen); if (sf) sf.castShadow = false;
 function drawScreen(r) {
  if (!screen) return;
  const c = screen.canvas.getContext('2d');
  c.fillStyle = '#0c202a'; c.fillRect(0, 0, 1152, 768);
  const text = (s, x, y, size = 28, color = '#d7eaec') => { c.fillStyle = color; c.font = `${size}px ${size > 36 ? 'monospace' : 'sans-serif'}`; c.textAlign = 'left'; c.fillText(s, x, y); };
  text('PXRD  /  ' + (compact ? 'MODULE' : 'BENCH'), 30, 43, 32, '#62d0ca');
  text('SAMPLE: ' + r.sample, 790, 43, 29, '#f0ce81');
  text(r.status + (r.running ? `  ${r.progress}/${r.total}` : ''), 30, 85, 26);
  text('LIVE  2θ / deg', 32, 123, 24); text(r.angle.toFixed(2) + '°', 32, 179, 55);
  text('RATE / cps', 450, 123, 24); text(r.liveCps === null ? '----' : String(r.liveCps), 450, 179, 55);
  text(`TRIM ${r.zero >= 0 ? '+' : ''}${r.zero.toFixed(2)}°`, 790, 130, 29, '#f0ce81');
  text(`DWELL  ${r.dwell.toFixed(2)} s`, 790, 174, 28);
  text(`START ${r.start.toFixed(2)}°     END ${r.end.toFixed(2)}°     STEP 0.04°`, 32, 221, 28);
  const gx = 94, gy = 258, gw = 1000, gh = 295, graph = r.graph;
  c.fillStyle = '#06151d'; c.fillRect(gx, gy, gw, gh);
  const ymax = graph?.yMax ?? 6000;
  for (let i = 0; i <= 4; i++) {
   const y = gy + gh * i / 4; c.strokeStyle = '#263d48'; c.lineWidth = 1;
   c.beginPath(); c.moveTo(gx, y); c.lineTo(gx + gw, y); c.stroke();
   text(String(Math.round(ymax * (1 - i / 4))), 5, y + 8, 22, '#93adb6');
  }
  for (let i = 0; i <= 5; i++) {
   const x = gx + gw * i / 5; c.strokeStyle = '#263d48'; c.beginPath(); c.moveTo(x, gy); c.lineTo(x, gy + gh); c.stroke();
   const a = (graph?.start ?? r.start) + i / 5 * ((graph?.end ?? r.end) - (graph?.start ?? r.start));
   text(a.toFixed(1), x - 25, gy + gh + 34, 24, '#b5cbd0');
  }
  text('cps', 4, 244, 22, '#93adb6'); text('2θ / deg', 960, 622, 25, '#93adb6');
  if (graph) {
   c.strokeStyle = '#69e0d0'; c.lineWidth = 2.5; c.beginPath(); let begun = false;
   graph.heights.forEach((v, i) => { if (v === null) return; const x = gx + i / 639 * gw, y = gy + gh - v / 220 * gh;
    if (begun) c.lineTo(x, y); else { c.moveTo(x, y); begun = true; } }); c.stroke();
   if (r.cursor) {
    const x = gx + (r.cursor.angle - graph.start) / (graph.end - graph.start) * gw;
    c.strokeStyle = '#f2c262'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, gy); c.lineTo(x, gy + gh); c.stroke();
    text(`CURSOR ${r.cursor.angle.toFixed(2)}°    ${r.cursor.cps} cps`, 30, 674, 41, '#f2d397');
    text(`CH ${r.cursor.index} / ${r.progress - 1}    ${r.cursor.counts} counts`, 30, 717, 26);
   }
   text(`MEM ${graph.sample} | ZERO ${graph.zero >= 0 ? '+' : ''}${graph.zero.toFixed(2)}°`, 656, 717, 25, '#a1bdc5');
  } else text('NO SCAN  •  MEMORY EMPTY', 220, 415, 32, '#a1bdc5');
  text('CURSOR 0.01°', 30, 751, 21, '#91aab3');
  screen.texture.needsUpdate = true;
 }
 let last = '', maxPenetration = 0;
 const baseRender = stage.render;
 function sync() {
  arm.rotation.z = state.armAngle * Math.PI / 180;
  carousel.rotation.z = state.sample === 'Si' ? 0 : Math.PI;
  for (const id of KNOBS) {
   h.spin(knobs[id], -2 * Math.PI * state.winding[id] + Math.PI / 2);
   maxPenetration = Math.max(maxPenetration, (L.controls[id][2] - 3.6) - (knobs[id].position.z - 3.5), 0);
  }
  lamp.color.set(state.power ? '#d95c34' : '#44392d'); lamp.emissive.set(state.running ? '#762a06' : '#000000');
  const r = read(), key = JSON.stringify(r); if (key !== last) { drawScreen(r); last = key; }
 }
 sync();
 return {...stage, render(v) { sync(); baseRender(v); }, audit() {
  return {max_recorded_penetration: maxPenetration,
   scope: 'mm; knob underside versus mounting rings only. Fixed joints, carousel bearings and deliberate cutaway shield are excluded.',
   detector_2theta_deg: state.armAngle, motor_travel_deg: [G.motorMin, G.motorMax],
   radial_distance_mm: R, variant: state.variant, controls: [...KNOBS, ...BUTTONS]};
 }};
}
