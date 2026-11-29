import {RX} from './dispersion-signal.js';
import {acquisitionReadout, scopeAxis} from './dispersion-acquisition.js';

const COLORS = {NMR: '#81efef', LOAD: '#ffc277', CAL: '#dda8ff'};
const fixed = (n, d, signed = false) => n === null || n === undefined ? '---' : (signed && n >= 0 ? '+' : '') + n.toFixed(d);
export function drawDispersionScreen(c, state) {
 const rx = state.rx, r = acquisitionReadout(rx), W = c.canvas.width, H = c.canvas.height;
 c.fillStyle = '#081d2b'; c.fillRect(0, 0, W, H);
 c.textBaseline = 'middle'; c.textAlign = 'left';
 function text(s, x, y, color = '#d7eced', size = 26) {
  c.font = `${size}px monospace`; c.fillStyle = color; c.fillText(s, x, y);
 }
 text(`CENTER ${state.frequencyMHz.toFixed(3)} MHz`, 24, 26);
 text(`HALL Bx ${state.fieldT.toFixed(4)} T`, 585, 26);
 text(`RF ${state.power ? 'ON ' : 'OFF'}  ${r.input}`, 1150, 26, '#ffeab0');
 text(`RF ${r.rfMHz.toFixed(3)} MHz  X ${fixed(Number(state.signalMV.toFixed(2)), 2, true)} mV`, 24, 59, '#b4fbd9', 25);
 text(`REF ${r.phaseDeg.toFixed(1)} deg`, 710, 59, '#ffeab0', 25);
 text(`SPAN ${r.spanMHz.toFixed(3)} MHz  ${r.status}`, 1040, 59, '#d7eced', 23);
 function legend(mode, x) {
  const record = rx.records[mode];
  if (!record) { text(`${mode}: EMPTY`, 24, x, COLORS[mode], 21); return; }
  text(`${mode}: ${record.lowMHz.toFixed(3)}..${record.highMHz.toFixed(3)} MHz  REF ${record.phaseDeg.toFixed(1)}  H ${fixed(record.samples[0].fieldT, 4)}/${fixed(record.samples.at(-1).fieldT, 4)} T  RF ${record.power ? 'ON' : 'OFF'}`, 24, x, COLORS[mode], 21);
 }
 legend('NMR', 92); legend(rx.input === 2 ? 'CAL' : 'LOAD', 119);
 const left = 96, right = W - 34, top = 150, bottom = H - 141;
 const axis = scopeAxis(rx);
 const lo = axis?.lowMHz ?? Math.max(3, state.frequencyMHz - rx.spanMHz / 2);
 const hi = axis?.highMHz ?? Math.min(26, state.frequencyMHz + rx.spanMHz / 2);
 const px = f => left + (f - lo) / (hi - lo) * (right - left);
 const py = v => (top + bottom) / 2 - v / 200 * (bottom - top);
 c.lineWidth = 1;
 for (let v = -100; v <= 100; v += 25) {
  c.strokeStyle = v === 0 ? '#698191' : '#234351';
  c.beginPath(); c.moveTo(left, py(v)); c.lineTo(right, py(v)); c.stroke();
  if (v % 50 === 0) { c.textAlign = 'right'; text(String(v), left - 14, py(v), '#b8cbd2', 21); }
 }
 c.save(); c.translate(25, (top + bottom) / 2); c.rotate(-Math.PI / 2); c.textAlign = 'center';
 text('X / mV', 0, 0, '#b8cbd2', 21); c.restore();
 for (let n = 0; n <= 8; n++) {
  const x = left + n / 8 * (right - left);
  c.strokeStyle = '#234351'; c.beginPath(); c.moveTo(x, top); c.lineTo(x, bottom); c.stroke();
  if (n % 2 === 0) {
   c.textAlign = n === 0 ? 'left' : n === 8 ? 'right' : 'center';
   text((lo + (hi - lo) * n / 8).toFixed(3), x, bottom + 23, '#b8cbd2', 22);
  }
 }
 c.textAlign = 'right'; text('f / MHz', right, bottom + 47, '#b8cbd2', 19);
 c.save(); c.beginPath(); c.rect(left, top, right - left, bottom - top); c.clip();
 for (const mode of ['NMR', rx.input === 2 ? 'CAL' : 'LOAD']) {
  const record = rx.run?.input === mode ? rx.run : rx.records[mode];
  if (!record) continue;
  c.strokeStyle = COLORS[mode]; c.lineWidth = mode === 'NMR' ? 2.8 : 2;
  c.beginPath(); record.samples.forEach((p, i) => {
   const x = px(p.frequencyMHz), y = py(p.signalMV);
   if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
  }); c.stroke();
 }
 c.restore();
 for (const [key, label, color] of [['cursorA', 'A', '#ffffad'], ['cursorB', 'B', '#ffb9d8']]) {
  const x = left + rx[key] / RX.intervals * (right - left);
  c.strokeStyle = color; c.lineWidth = 1.6; c.setLineDash([7, 5]);
  c.beginPath(); c.moveTo(x, top); c.lineTo(x, bottom); c.stroke(); c.setLineDash([]);
  c.textAlign = 'center'; text(label, x, top + 13, color, 21);
 }
 if (!axis) { c.textAlign = 'center'; text('NO STORED TRACE', (left + right) / 2, (top + bottom) / 2 - 30, '#789aaa', 30); }
 c.textAlign = 'left';
 for (const [name, y, color] of [['A', H - 66, '#ffffad'], ['B', H - 27, '#ffb9d8']]) {
  const p = r.scope[name];
  text(`${name}[${String(p.index).padStart(3, '0')}] ${fixed(p.frequencyMHz, 3)} MHz`, 24, y, color, 24);
  text(`NMR ${fixed(p.nmrMV, 2, true)} mV`, 475, y, COLORS.NMR, 24);
  const mode = rx.input === 2 ? 'CAL' : 'LOAD', value = rx.input === 2 ? p.calMV : p.loadMV;
  text(`${mode} ${fixed(value, 2, true)} mV`, 860, y, COLORS[mode], 24);
  text(`H(${p.hallSource ?? '-'}) ${fixed(p.hallT, 4)} T`, 1260, y, '#cbdde4', 22);
 }
}
