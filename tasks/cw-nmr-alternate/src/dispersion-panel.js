import {G, FRONT} from './geometry.js';
import {RX} from './dispersion-signal.js';
import {STATIC_SITE, attachmentClearances} from './local-field.js';
import {drawDispersionScreen} from './dispersion-screen.js';

export const DISP_PANEL = Object.freeze({
 faceY: -91,
 enclosure: {size: [560, 180, 290], pos: [795, 0, 165]},
 controls: {
  field: {x: 554, y: -100, z: 64, r: 18},
  frequency: {x: 642, y: -100, z: 64, r: 22},
  phase: {x: 733, y: -100, z: 64, r: 18},
  span: {x: 818, y: -100, z: 64, r: 18},
  cursorA: {x: 903, y: -100, z: 64, r: 18},
  cursorB: {x: 988, y: -100, z: 64, r: 18},
  power: {x: 555, y: -96, z: 298, r: 7},
  input: {x: 1042, y: -96, z: 82, r: 8},
  acquire: {x: 1042, y: -96, z: 45, r: 8},
 },
});
export function dispersionView() {
 return {horizontal: 0, vertical: 2, zoom: 2.10, target: [793, -94, 172]};
}
export function dispersionControlsView() {
 return {horizontal: 0, vertical: 1, zoom: 2.8, target: [793, -94, 60]};
}
export function panelClearances() {
 const entries = Object.entries(DISP_PANEL.controls), gaps = {};
 for (let i = 0; i < entries.length; i++) for (let j = i + 1; j < entries.length; j++) {
  const [a, p] = entries[i], [b, q] = entries[j];
  gaps[`${a}-${b}`] = Math.hypot(p.x - q.x, p.z - q.z) - p.r - q.r;
 }
 gaps.shaftToFace = DISP_PANEL.faceY - (-100 + 3.5);
 gaps.panelToMagnet = 515 - 489;
 gaps.panelToBenchEdge = 1100 - 1075;
 return gaps;
}

// Called after drawing the unchanged magnet/specimen. Everything below is
// the selected dispersion fixture; the absorption receiver is untouched.
export function makeDispersionPanel(s, h, state, ledOn, ledOff) {
 const root = s.root, m = s.materials;
 const cream = s.mat('#e5e3d6', .1, .6), purple = s.mat('#534766', .4, .4);
 const print = (str, size, pos, color = '#23343f') => h.print(root, str, size, pos, color, 'y');
 for (const x of [555, 1035]) for (const y of [-64, 64]) s.cylinder(root, 10, 10, [x, y, 15], m.rubber);
 s.box(root, DISP_PANEL.enclosure.size, DISP_PANEL.enclosure.pos, purple);
 s.box(root, [556, 1, 286], [795, -90.5, 165], cream);
 for (const x of [525, 1065]) for (const z of [30, 300]) s.bolt(root, [x, -91.7, z], 2.4, 'y');
 for (let i = 0; i < 20; i++) s.box(root, [3, 35, .5], [660 + i * 12, 40, 310.25], m.ink);
 for (const x of [743, 847]) s.box(root, [8, 12, 17], [x, -10, 318.5], m.black);
 s.box(root, [112, 12, 8], [795, -10, 331], m.black);
 
 print('60.00 mV   /   50 ohm', [448, 7.5], [813, -91.7, 285]);
 
 // A receive-link delay reel and matched RF relay are internal to this
 // enclosure. The input calibration is routed through that SAME link.
 const texture = s.texture(1536, 488, () => {});
 s.box(root, [516, 3, 168], [795, -92.5, 197], m.black);
 const screen = s.panel(root, [510, 162], [795, -95.1, 197], texture, 'y');
 if (screen) screen.castShadow = false;
 const knobs = {};
 const labels = {field: ['DC FIELD', '0.025 T/rev'], frequency: ['RF CENTER', '2.5 MHz/rev'],
  phase: ['REF PHASE', '90 deg/rev'], span: ['RF SPAN', '2 MHz/rev'],
  cursorA: ['CURSOR A', '128 pts/rev'], cursorB: ['CURSOR B', '128 pts/rev']};
 for (const [id, [name, units]] of Object.entries(labels)) {
  const p = DISP_PANEL.controls[id], end = p.y + 3.5;
  s.cylinder(root, 4, DISP_PANEL.faceY - end, [p.x, (DISP_PANEL.faceY + end) / 2, p.z], m.steel, 'y');
  const knob = s.knob(root, [p.x, p.y, p.z], p.r, 'y');
  const pointer = knob.children.at(-1); pointer.scale.x = .38; pointer.position.x = p.r * .55;
  s.register(id, knob, ['turn']); knobs[id] = knob;
  print(name, [id === 'frequency' ? 69 : 64, 8], [p.x, -91.7, 105]);
  const range = {field: '0.26-0.46 T', frequency: '3-26 MHz', phase: '0-360 deg', span: '0.6-23 MHz', cursorA: '0-512 pts', cursorB: '0-512 pts'}[id];
  
  
  const divisions = id.startsWith('cursor') ? 32 : 40;
  for (let n = 0; n < divisions; n++) {
   const a = 2 * Math.PI * n / divisions, r = p.r + 5, major = n % (divisions / 4) === 0;
   const tick = s.box(root, [major ? 1 : .6, .4, major ? 3.2 : 1.7], [p.x + r * Math.sin(a), -91.7, p.z + r * Math.cos(a)], m.ink);
   tick.rotation.y = a;
  }
 }
 for (const id of ['power', 'input', 'acquire']) {
  const p = DISP_PANEL.controls[id];
  const button = s.cylinder(root, p.r, 8, [p.x, p.y, p.z], m.black, 'y');
  s.register(id, button, ['press']);
 }
 print('RF', [20, 8], [577, -91.7, 298]);
 print('INPUT', [35, 7], [1042, -91.7, 101]);
 print('N/L/Q', [34, 6], [1042, -91.7, 66]);
 print('SINGLE', [36, 6], [1042, -91.7, 29]);
 const led = s.cylinder(root, 2.3, 1, [596, -91.6, 298], ledOff, 'y');
 for (const [x, y] of [[590, 45], [830, 42], [930, 42]]) {
  s.cylinder(root, 5, 4, [x, y, 312], m.metal);
  s.cylinder(root, 2, 2, [x, y, 315], m.black);
 }
 let maxPenetration = 0;
 function auditClearances() {
  const gaps = {...panelClearances(), ...(state.trimAttachment ? attachmentClearances(STATIC_SITE) : {})};
  maxPenetration = Math.max(maxPenetration, ...Object.values(gaps).map(x => -x), 0);
 }
 function render(view = FRONT) {
  for (const [id, knob] of Object.entries(knobs)) h.spin(knob, -2 * Math.PI * state.winding[id]);
  led.material = state.power ? ledOn : ledOff;
  if (texture) { drawDispersionScreen(texture.canvas.getContext('2d'), state); texture.texture.needsUpdate = true; }
  auditClearances(); s.render(view);
 }
 auditClearances();
 return {...s, render, audit: () => ({max_recorded_penetration: maxPenetration,
  control_clearances_mm: panelClearances(),
  ...(state.trimAttachment ? {attachment_clearances_mm: attachmentClearances(STATIC_SITE)} : {}),
  scope: 'mm; actual dispersion panel/control envelopes and unchanged attachment. Shaft seating, bonded supports and cable endpoints excluded.'})};
}
