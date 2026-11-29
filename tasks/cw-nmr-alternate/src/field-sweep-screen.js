import {cursorReading} from './field-sweep-physics.js';

// A real sampled two-channel scope, not a curve evaluated at render time.
export function drawSweepScreen(c, state) {
 const W = 1000, H = 510;
 c.save(); c.scale(c.canvas.width / W, c.canvas.height / H);
 c.fillStyle = '#081b24'; c.fillRect(0, 0, W, H);
 c.textBaseline = 'middle'; c.textAlign = 'left';
 const text = (s, x, y, size = 20, color = '#dcecf3') => {
  c.fillStyle = color; c.font = `${size}px monospace`; c.fillText(s, x, y);
 };
 const sc = state.scope, cap = sc.capture, live = sc.live;
 const period = cap?.periodS ?? 1 / state.rateHz;
 const center = cap?.setFieldT ?? state.setFieldT;
 const freq = cap?.frequencyMHz ?? state.frequencyMHz;
 text(`${sc.running ? 'RUN' : 'HOLD'}   RECORD ${(period).toFixed(3)} s   RF ${freq.toFixed(3)} MHz`, 22, 22, 24,
  sc.running ? '#8fedb7' : '#ffda81');
 text('CH1  AC bridge  15 mV/div     CH2  Hall  5 mT/div', 22, 51, 20);
 text(`TIME ${(period / 10).toFixed(3)} s/div   trigger: drive negative crest`, 22, 76, 18, '#8da8b9');
 const left = 105, right = 968, width = right - left;
 const top1 = 104, bottom1 = 270, top2 = 315, bottom2 = 413;
 const vx = f => left + width * f;
 const vy = mv => bottom1 - (mv + 30) / 90 * (bottom1 - top1);
 const by = B => bottom2 - (B - center + .015) / .03 * (bottom2 - top2);
 function grid(top, bottom, labels) {
  c.strokeStyle = '#24414d'; c.lineWidth = 1;
  for (let i = 0; i <= 10; i++) {
   const x = vx(i / 10); c.beginPath(); c.moveTo(x, top); c.lineTo(x, bottom); c.stroke();
  }
  for (let i = 0; i <= 6; i++) {
   const y = top + (bottom - top) * i / 6;
   c.beginPath(); c.moveTo(left, y); c.lineTo(right, y); c.stroke();
   c.textAlign = 'right'; text(labels(i), left - 10, y, 16, '#a9bec8'); c.textAlign = 'left';
  }
 }
 grid(top1, bottom1, i => String(60 - 15 * i));
 grid(top2, bottom2, i => (center + .015 - .005 * i).toFixed(4));
 text('mV', 23, 94, 18, '#ffd26b');
 text('T', 32, 300, 18, '#68dbea');
 text('Detector / actual acquired samples', 140, 94, 16, '#ffd26b');
 text('Absolute Bx at calibrated Hall head', 140, 301, 16, '#68dbea');
 for (let i = 0; i <= 10; i++) {
  c.textAlign = i === 0 ? 'left' : i === 10 ? 'right' : 'center';
  text((period * i / 10).toFixed(2), vx(i / 10), 433, 16, '#a9bec8');
 }
 c.textAlign = 'left';
 function trace(record, alpha) {
  if (!record?.samples.length) return;
  c.save(); c.globalAlpha = alpha;
  for (const [top, bottom, key, y, color] of [
   [top1, bottom1, 'signalMV', vy, '#ffd26b'],
   [top2, bottom2, 'fieldT', by, '#68dbea'],
  ]) {
   c.save(); c.beginPath(); c.rect(left, top - 2, width, bottom - top + 4); c.clip();
   c.strokeStyle = color; c.lineWidth = 2.3; c.beginPath();
   record.samples.forEach((p, i) => i ? c.lineTo(vx(p.fraction), y(p[key])) : c.moveTo(vx(p.fraction), y(p[key])));
   c.stroke();
   if (record === live && sc.running) {
    const last = record.samples.at(-1);
    c.fillStyle = color; c.beginPath(); c.arc(vx(last.fraction), y(last[key]), 4.5, 0, 2 * Math.PI); c.fill();
   }
   c.restore();
  }
  c.restore();
 }
 trace(cap, sc.running && live ? .32 : 1);
 if (sc.running) trace(live, 1);
 if (!cap) text('NO COMPLETE RECORD', 126, 190, 19);
 for (const [id, fraction, color, row] of [
  ['A', state.cursorA, '#fff6d8', 461], ['B', state.cursorB, '#efa5e0', 489],
 ]) {
  const p = cursorReading(cap, fraction);
  c.strokeStyle = color; c.lineWidth = 1.3; c.setLineDash([5, 4]);
  c.beginPath(); c.moveTo(vx(fraction), top1); c.lineTo(vx(fraction), bottom2); c.stroke(); c.setLineDash([]);
  text(id, vx(fraction) + (fraction > .96 ? -20 : 5), 284, 19, color);
  text(p ? `${id}  t=${p.seconds.toFixed(4)} s   B=${p.fieldT.toFixed(5)} T   V=${p.signalMV.toFixed(2)} mV`
   : `${id}  manual time cursor — no stored samples`, 22, row, 22, color);
 }
 if (sc.settingsChanged && cap) {
  c.fillStyle = '#081b24'; c.fillRect(235, 167, 646, 32);
  text('SETTINGS CHANGED — stored record is unchanged', 247, 183, 20, '#f1b58b');
 }
 c.restore();
}

export function drawCurrentMeter(c, state) {
 const w = c.canvas.width, h = c.canvas.height;
 c.fillStyle = '#ece9d7'; c.fillRect(0, 0, w, h);
 c.fillStyle = '#203842'; c.textAlign = 'center'; c.textBaseline = 'middle';
 c.font = `${h * .22}px monospace`;
 c.fillText(`COIL CURRENT / A      ${state.sweep ? 'SINE OUTPUT ON' : 'OUTPUT OFF'}`, w / 2, h * .19);
 const x = a => w * (.08 + .84 * (a + 4) / 8), y = h * .7;
 c.strokeStyle = '#203842'; c.lineWidth = 2;
 c.beginPath(); c.moveTo(x(-4), y); c.lineTo(x(4), y); c.stroke();
 c.font = `${h * .2}px monospace`;
 for (let a = -4; a <= 4; a++) {
  c.beginPath(); c.moveTo(x(a), y); c.lineTo(x(a), y - h * .18); c.stroke();
  c.fillText(String(a), x(a), h * .42);
 }
 c.strokeStyle = '#ad4034'; c.lineWidth = 4;
 c.beginPath(); c.moveTo(x(state.ammeterA), h * .49); c.lineTo(x(state.ammeterA), h * .96); c.stroke();
}
