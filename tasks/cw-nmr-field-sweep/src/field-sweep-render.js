import {createStage, THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {S, SWEEP_FRONT, KNOBS, coilTurns, apparatusClearances} from './field-sweep-geometry.js';
import {drawSweepScreen, drawCurrentMeter} from './field-sweep-screen.js';
import {sweepSite, attachmentClearances} from './local-field.js';
import {drawMicrocell} from './local-field-render.js';

export function makeSweepRenderer(canvas, state, renderSize) {
 const s = createStage(canvas, {renderSize}), h = hardware(s), root = s.root, m = s.materials;
 const copper = s.mat('#bf783b', .75, .3), sweepCopper = s.mat('#dc9651', .72, .33);
 const enamel = s.mat('#345769', .5, .4), cream = s.mat('#ece9df', .1, .65);
 const scopeBlue = s.mat('#304e69', .5, .4), green = s.mat('#2e736b', .35, .42);
 const glass = s.mat('#cee9e2', .05, .15);
 glass.transparent = true; glass.opacity = .27; glass.depthWrite = false;
 const liquid = s.mat('#d5ae65', .1, .5);
 const ledOn = s.mat('#62eab6'), ledOff = s.mat('#1a3e36'), amber = s.mat('#f4c05e');
 const text = (t, size, pos, color = '#243945') => h.print(root, t, size, pos, color, 'y');

 s.box(root, S.bench.size, S.bench.pos, m.bench);
 s.box(root, [1400, 8, 29], [700, -247, -5], m.black);
 text('CW NMR  /  AC FIELD-SWEEP BENCH', [540, 14], [700, -251.5, -3], '#e0eaef');
 const [cx, cy, cz] = S.magnet.center;
 for (const x of S.magnet.legX) {
  s.box(root, [70, 150, 18], [x, cy, 19], m.black);
  s.box(root, [40, 132, 278], [x, cy, 213], enamel);
  for (const y of [cy - 58, cy + 58]) s.bolt(root, [x, y, 28.6], 3);
 }
 for (const [z, ht] of [[67, 34], [364, 32]])
  s.box(root, [280, 132, ht], [cx, cy, z], enamel);
 for (const x of S.magnet.stemX) s.cylinder(root, 34, 42, [x, cy, cz], m.steel, 'x');
 for (const x of S.magnet.poleX) s.cylinder(root, S.magnet.poleRadius, 24, [x, cy, cz], m.metal, 'x');
 for (const x of S.magnet.dcCoilX) {
  for (const dx of [-15, 15]) s.ring(root, 34.5, 48, 2, [x + dx, cy, cz], m.black, 'x');
  for (let j = 0; j < 10; j++) s.ring(root, 34.7, 46, 1.9, [x - 12.6 + j * 2.8, cy, cz], copper, 'x');
 }
 text('DC MAGNET  /  Bx', [213, 15], [cx, -1.7, 365], '#e8f0f2');

 // Instanced circular copper wires: all 360 turns have their physical radius
 // and axial position. No solid fake coil disks or intersecting sample parts.
 const turns = coilTurns(), radii = [...new Set(turns.map(t => t.radius))];
 for (const r of radii) {
  const rows = turns.filter(t => t.radius === r);
  const geometry = new THREE.TorusGeometry(r, S.sweepCoil.wireRadius, 8, 96);
  geometry.rotateY(Math.PI / 2);
  const coil = new THREE.InstancedMesh(geometry, sweepCopper, rows.length);
  rows.forEach((t, i) => coil.setMatrixAt(i, new THREE.Matrix4().makeTranslation(cx + t.x, cy, cz)));
  coil.castShadow = true; coil.receiveShadow = true; root.add(coil);
 }
 const sc = S.sweepCoil;
 for (const side of [-1, 1]) for (const d of [-8.1, 8.1])
  s.ring(root, 45.1, 55, .65, [cx + side * (sc.centerX + d), cy, cz], cream, 'x');
 // A nonmagnetic sample seat. Its top contacts the closed tube bottom.
 s.box(root, [22, 24, 10], [cx, cy, 89], cream);
 s.cylinder(root, 5, 96, [cx, cy, 142], cream);
 s.cylinder(root, 7, 5, [cx, cy, 192.5], m.black);
 if (state.trimAttachment) {
  drawMicrocell(s, h, sweepSite(S), 195, 275, glass, liquid);
 } else {
  s.ring(root, 3.1, 4, 80, [cx, cy, cz], glass, 'z');
  s.cylinder(root, 4, .7, [cx, cy, 195.35], glass);
  s.cylinder(root, 2.8, 57, [cx, cy, 224.2], liquid);
  s.cylinder(root, 4.5, 6, [cx, cy, 278], m.rubber);
 }
 for (let j = 0; j < 11; j++) s.ring(root, 6.2, 7.3, 1, [cx, cy, cz - 17 + j * 3.4], copper, 'z');
 for (const z of [cz - 19, cz + 19]) s.ring(root, 4.8, 8.1, 1, [cx, cy, z], cream, 'z');
 const hp = S.magnet.hallOffset;
 s.box(root, S.magnet.hallSize, [cx + hp[0], cy + hp[1], cz + hp[2]], m.black);
 s.box(root, [2, 1.5, 90], [cx, cy + hp[1], cz + 49.5], cream);
 h.cable(root, [[cx, cy + 11, 329.5], [cx, 148, 333], [460, 153, 333], [595, 140, 385], [595, 100, 382]], m.rubber, 1.1);
 h.cable(root, [[cx + 7.3, cy, 218], [291, 30, 209], [327, -15, 196], [435, -22, 210], [462, 40, 382], [542, 50, 382]], copper, .9);
 h.cable(root, [[cx + 7.3, cy, 252], [291, 30, 267], [325, -17, 300], [432, -20, 320], [454, 65, 389], [646, 50, 382]], m.rubber, .9);
 h.cable(root, [[255, 15, 235], [244, -17, 223], [216, -31, 169], [223, -80, 147], [224, -110, 146]], m.rubber, 1.3);
 h.cable(root, [[305, 15, 235], [317, -17, 223], [342, -31, 166], [340, -82, 147], [337, -110, 146]], copper, 1.3);
 h.cable(root, [[255, 115, 235], [254, 141, 284], [306, 141, 284], [305, 115, 235]], m.rubber, 1.1);

 function enclosure(d, color) {
  const [w, depth, ht] = d.size, [x, y, z] = d.pos, bottom = z - ht / 2;
  if (bottom > 10) for (const dx of [-w / 2 + 20, w / 2 - 20]) for (const dy of [-depth / 2 + 24, depth / 2 - 24])
   s.cylinder(root, 8, bottom - 10, [x + dx, y + dy, (bottom + 10) / 2], m.rubber);
  s.box(root, d.size, d.pos, color);
  s.box(root, [w - 3, 1, ht - 3], [x, d.faceY - .5, z], cream);
  for (const dx of [-w / 2 + 9, w / 2 - 9]) for (const dz of [-ht / 2 + 9, ht / 2 - 9])
   s.bolt(root, [x + dx, d.faceY - 1.1, z + dz], 2, 'y');
  for (let i = 0; i < 10; i++) s.box(root, [3, 29, .4], [x - 34 + 7 * i, y + 50, z + ht / 2 + .2], m.ink);
 }
 enclosure(S.radio, enamel); enclosure(S.scope, scopeBlue); enclosure(S.driver, green);
 text('CW RF + DC FIELD', [225, 15], [595, -101.2, 358]);
 text('SYNCHRONOUS FIELD-SWEEP SCOPE', [461, 15], [1000, -101.2, 361]);
 text('AC SWEEP COILS  /  SERIES DRIVE', [304, 11], [280, -226.2, 128]);
 const displays = [];
 function display(size, pos, draw, pixels = 1024) {
  s.box(root, [size[0] + 5, 2, size[1] + 5], [pos[0], pos[1] + 1.5, pos[2]], m.black);
  const tex = s.texture(pixels, Math.round(pixels * size[1] / size[0]), () => {});
  const panel = s.panel(root, size, pos, tex, 'y');
  if (panel) panel.castShadow = false;
  if (tex) displays.push({tex, draw});
 }
 function digital(c, value, suffix, detail = '') {
  const w = c.canvas.width, ht = c.canvas.height;
  c.fillStyle = '#102731'; c.fillRect(0, 0, w, ht);
  c.fillStyle = '#b9f4d8'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `500 ${ht * (detail ? .47 : .64)}px monospace`;
  c.fillText(value + ' ' + suffix, w / 2, ht * (detail ? .35 : .52), w * .94);
  if (detail) { c.fillStyle = '#b2c7cc'; c.font = `${ht * .23}px monospace`; c.fillText(detail, w / 2, ht * .8, w * .93); }
 }
 display([204, 35], [595, -104.1, 310], c => digital(c, state.frequencyMHz.toFixed(3), 'MHz'));
 text('RF FREQUENCY  /  CW 8 uT', [208, 10], [595, -101.2, 337]);
 display([204, 44], [595, -104.1, 168], c => digital(c, state.fieldT.toFixed(5), 'T', 'DC SET ' + state.setFieldT.toFixed(5) + ' T'));
 text('HALL PROBE  /  INSTANTANEOUS Bx', [218, 10], [595, -101.2, 199]);
 display([466, 238], [1000, -104.1, 228], c => drawSweepScreen(c, state), 2048);
 display([293, 29], [280, -229.1, 102], c => drawCurrentMeter(c, state));
 display([88, 12], [240, -229.1, 18], c => digital(c, state.amplitudeA.toFixed(2), 'A pk'));
 display([94, 12], [360, -229.1, 18], c => digital(c, state.rateHz.toFixed(3), 'Hz'));

 const knobs = {}, leds = {};
 for (const [id, p] of Object.entries(S.controls)) {
  const [x, y, z] = p.pos;
  if (p.button) {
   s.cylinder(root, p.radius + 2, 1.2, [x, p.faceY - 1.6, z], m.metal, 'y');
   const button = s.cylinder(root, p.radius, 8, p.pos, m.black, 'y');
   s.register(id, button, ['press']);
   leds[id] = s.cylinder(root, 2.3, .7, [x + 18, p.faceY - 1.5, z], ledOff, 'y');
  } else {
   const end = y + 3.5, panel = p.faceY - 1;
   s.cylinder(root, 3.3, panel - end, [x, (panel + end) / 2, z], m.steel, 'y');
   const knob = s.knob(root, p.pos, p.radius, 'y');
   const mark = knob.children.at(-1); mark.scale.x = .4; mark.position.x = p.radius * .54;
   knobs[id] = knob; s.register(id, knob, ['turn']);
   for (let j = 0; j < 40; j++) {
    const a = j * Math.PI / 20, r = p.radius + 6;
    const tick = s.box(root, [j % 10 ? .6 : 1.1, .4, j % 10 ? 2 : 3.6],
     [x + r * Math.sin(a), p.faceY - 1.2, z + r * Math.cos(a)], m.ink);
    tick.rotation.y = a;
   }
  }
 }
 text('FREQUENCY', [98, 10], [620, -101.2, 284]);
 text('2.5 MHz/rev', [113, 9], [620, -101.2, 210]);
 text('RF', [37, 10], [520, -101.2, 270]);
 text('DC FIELD', [112, 11], [595, -101.2, 131]);
 text('0.260-0.460 T', [158, 10], [595, -101.2, 51]);
 text('0.025 T/rev', [142, 9], [595, -101.2, 34]);
 text('OUTPUT', [54, 9], [151, -226.2, 75]);
 text('I / O', [36, 8], [151, -226.2, 29]);
 text('AMPLITUDE  1 A/rev', [108, 9], [240, -226.2, 78]);
 text('RATE  .25 Hz/rev', [104, 9], [360, -226.2, 78]);
 text('RUN / HOLD', [84, 11], [803, -101.2, 91]);
 text('CURSOR A', [99, 11], [942, -101.2, 94]);
 text('CURSOR B', [99, 11], [1090, -101.2, 94]);
 text('manual time cursors: 0.25 record/rev', [288, 10], [1016, -101.2, 30]);
 text('AC .8 s', [64, 10], [1204, -101.2, 65]);
 text('LP 2 ms', [64, 10], [1204, -101.2, 46]);
 for (const [x, y, top] of [[542, 50, 376], [595, 100, 376], [646, 50, 376], [224, -110, 140], [337, -110, 140]]) {
  s.cylinder(root, 4.5, 4, [x, y, top + 2], m.metal);
  s.cylinder(root, 2, 2, [x, y, top + 5], m.black);
 }

 let maxPenetration = 0;
 function audit() {
  const clearances = {...apparatusClearances(),
   ...(state.trimAttachment ? attachmentClearances(sweepSite(S)) : {})};
  maxPenetration = Math.max(maxPenetration, 0, ...Object.values(clearances).map(x => -x));
  return {
   max_recorded_penetration: maxPenetration, minimum_clearance_mm: Math.min(...Object.values(clearances)),
   clearances_mm: clearances,
   scope: 'mm; all rotating knob envelopes, panel spacing, pole gap, sweep wires, sample, RF coil and Hall head. Fixed electrical joints and bonded supports excluded.',
   travel: Object.fromEntries(Object.entries(KNOBS).map(([id, k]) => [id, {value: state[k.key], min: k.min, max: k.max, revolutions: state.winding[id]}])),
  };
 }
 function render(view = SWEEP_FRONT) {
  for (const [id, knob] of Object.entries(knobs)) h.spin(knob, -2 * Math.PI * state.winding[id]);
  leds.power.material = state.power ? ledOn : ledOff;
  leds.sweep.material = state.sweep ? ledOn : ledOff;
  leds.hold.material = state.scope.running ? ledOn : amber;
  for (const {tex, draw} of displays) { draw(tex.canvas.getContext('2d')); tex.texture.needsUpdate = true; }
  audit(); s.render(view);
 }
 return {...s, render, audit};
}
