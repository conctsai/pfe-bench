import {THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {SAMPLER as S} from './sampled-readout.js';

export function samplerView() {
 return {target: [S.x, S.y, 117], horizontal: 0, vertical: 72, zoom: 3.15};
}

export function paintSampler(display, state) {
 const c = display.canvas.getContext('2d'), record = state.capture;
 c.fillStyle = '#10272c'; c.fillRect(0, 0, 768, 255);
 c.textAlign = 'left'; c.textBaseline = 'middle';
 const text = (s, x, y, size, color = '#d5efe3') => {
  c.font = `${size}px monospace`; c.fillStyle = color; c.fillText(s, x, y);
 };
 text('Fs / Hz', 18, 32, 25, '#91b3b4');
 text(state.sampleHz.toFixed(1), 18, 89, 49);
 text(record ? `${record.points.length} samples` : 'NO RECORD', 18, 148, 23);
 text(record ? `${record.gateMs.toFixed(1)} ms` : 'I/Q INPUT', 18, 194, 23, '#91b3b4');
 const p = {x: 280, y: 41, w: 458, h: 144};
 c.lineWidth = 1; c.strokeStyle = '#34545b';
 for (const q of [-1, 0, 1]) {
  const y = p.y + p.h * (1 - q) / 2;
  c.beginPath(); c.moveTo(p.x, y); c.lineTo(p.x + p.w, y); c.stroke();
  text(q > 0 ? '+1' : String(q), p.x - 36, y, 17, '#91b3b4');
 }
 for (let t = 0; t <= 100; t += 25) {
  const x = p.x + p.w * t / 100;
  c.beginPath(); c.moveTo(x, p.y); c.lineTo(x, p.y + p.h); c.stroke();
  text(String(t), x - (t === 100 ? 27 : 5), p.y + p.h + 22, 17, '#91b3b4');
 }
 text('I', 284, 19, 19, '#ff859b'); text('Q', 334, 19, 19, '#79d6fb');
 text('normalized', 393, 19, 18, '#91b3b4'); text('ms', 708, 235, 18, '#91b3b4');
 if (record) for (const [key, color] of [['i', '#ff859b'], ['q', '#79d6fb']]) {
  c.strokeStyle = color; c.fillStyle = color; c.lineWidth = 1.6; c.beginPath();
  record.points.forEach((point, j) => {
   const x = p.x + p.w * point.ms / 100, y = p.y + p.h * (1 - point[key]) / 2;
   if (j) c.lineTo(x, y); else c.moveTo(x, y);
  });
  c.stroke();
  for (const point of record.points) {
   const x = p.x + p.w * point.ms / 100, y = p.y + p.h * (1 - point[key]) / 2;
   c.beginPath(); c.arc(x, y, 2.5, 0, 2 * Math.PI); c.fill();
  }
 }
 display.texture.needsUpdate = true;
}

export function makeSampler(s, state) {
 const {root, box, materials: m, mat} = s, h = hardware(s);
 const g = new THREE.Group(); g.position.set(S.x, S.y, 0); root.add(g);
 const pale = mat('#d6dedc', .25, .42), graphite = mat('#3f474b', .5, .45);
 h.housing(g, [S.width, S.depth, S.height], [0, 0, S.z], pale, 9);
 // Standoffs meet the existing rubber feet at z=24 and the bench at z=0.
 for (const x of [-S.width / 2 + 12, S.width / 2 - 12])
  for (const y of [-S.depth / 2 + 12, S.depth / 2 - 12])
   s.cylinder(g, 7, 24, [x, y, 12], m.rubber);
 box(g, [272, 99, 5], [0, 41, 139], graphite);
 const display = s.texture(768, 255, () => {});
 const panel = s.panel(g, [256, 85], [0, 41, 142.6], display);
 if (panel) panel.castShadow = false;
 h.print(g, 'I/Q PHASE SAMPLER', [256, 11], [0, 99, 136.3]);
 const knob = h.dialKnob(g, [0, -63, 141], 18);
 s.register('sampler', knob, ['turn']);
 for (let j = 0; j < 50; j++) {
  const a = Math.PI / 2 - j * 2 * Math.PI / 50, major = j % 10 === 0;
  const tick = box(g, [major ? 5 : 2.5, .5, .2],
   [30 * Math.cos(a), -63 + 30 * Math.sin(a), 136.4], m.ink);
  tick.rotation.z = a;
  if (major) h.print(g, String(j / 50 * S.hzPerTurn), [13, 6],
   [40 * Math.cos(a), -63 + 40 * Math.sin(a), 136.5]);
 }
 h.print(g, 'CLOCK', [73, 9], [-93, -54, 136.4]);
 h.print(g, '120 - 240 Hz', [82, 8], [-93, -78, 136.4]);
 h.print(g, 'SAMPLE RATE', [102, 9], [91, -55, 136.4]);
 h.print(g, '10 Hz / rev', [91, 8], [93, -78, 136.4]);
 h.cable(root, [[1615, -311, 83], [1660, -301, 74],
  [1740, -307, 75], [S.x - S.width / 2, -311, 83]], m.rubber, 2);
 let previous = undefined, previousRate = null;
 return {
  group: g, knob,
  update() {
   h.spin(knob, Math.PI / 2 - 2 * Math.PI * state.winding.sampler);
   if (!display || (previous === state.capture && previousRate === state.sampleHz)) return;
   paintSampler(display, state); previous = state.capture; previousRate = state.sampleHz;
  },
  audit: () => ({controller_x_gap_mm: S.x - S.width / 2 - 1615,
   ruler_y_gap_mm: -207 - (S.y + S.depth / 2),
   bench_front_margin_mm: S.y - S.depth / 2 + 560, support_plane_gap_mm: 0,
   scope: 'Fixed sampler housing versus controller/ruler/table edge; fitted cable plugs excluded.'})
 };
}
