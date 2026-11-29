// Canvas textures are refreshed exclusively from public, quantized meter data.
const COLORS = {bg: '#0d1c2a', ink: '#e4f2f4', grid: '#315064',
  muted: '#aac5d4', voltage: '#63e6df', current: '#ffd085', A: '#7cc1ff', B: '#ff9e87'};
const fmt = (v, places) => v === null || v === undefined ? '—' : v.toFixed(places);
function text(c, s, x, y, size = 28, color = COLORS.ink, align = 'left') {
  c.fillStyle = color; c.font = `${size}px sans-serif`;
  c.textAlign = align; c.textBaseline = 'middle'; c.fillText(s, x, y);
}

export function drawLogger(tex, reading) {
  if (!tex) return;
  const c = tex.canvas.getContext('2d'), {panel: p, chart: w, cursors} = reading;
  c.fillStyle = COLORS.bg; c.fillRect(0, 0, 1600, 724);
  text(c, p.hardened ? 'V / P / I' : 'V / I', 34, 34, 31);
  text(c, `LIVE  V ${fmt(p.voltageV, 3)} V  ${p.hardened ? `P ${fmt(p.polarizationV, 3)} V  ` : ''}I ${fmt(p.currentUA, 3)} µA`,
    1564, 34, p.hardened ? 29 : 35, COLORS.voltage, 'right');
  text(c, w ? `${p.memory ? 'MEM' : 'SWEEP'} ${w.id} · ${p.hardened ? w.route : w.triggerContact.toUpperCase()} · ${w.status.toUpperCase()}`
    : 'SINGLE SWEEP   ·   READY', 35, 79, 24, COLORS.muted);
  const dt = w?.timebaseSecondsPerDiv ?? p.selectedTimebaseSeconds;
  const dv = w?.voltsPerDiv ?? p.selectedVoltsPerDiv;
  text(c, `${fmt(dt, 3)} s/div     ${fmt(dv, 2)} V/div     I: 5 µA/div`, 1564, 79, 24, COLORS.muted, 'right');
  const x0 = 102, x1 = 1517, width = x1 - x0;
  const vy = 122, vh = 268, iy = 431, ih = 112;
  const span = w?.spanSeconds ?? 10 * dt, vmax = w?.voltageMaxV ?? (p.hardened ? 5 : 6) * dv;
  const vmin = w?.voltageMinV ?? (p.hardened ? -dv : 0);
  const imin = w?.currentMinUA ?? (p.hardened ? -5 : 0), imax = 25;
  const X = t => x0 + width * t / span;
  function grid(y, height, divisions, min, max, unit, color) {
    c.lineWidth = 1.3; c.strokeStyle = COLORS.grid;
    c.beginPath();
    for (let k = 0; k <= 10; k++) {
      const x = x0 + width * k / 10; c.moveTo(x, y); c.lineTo(x, y + height);
    }
    for (let k = 0; k <= divisions; k++) {
      const row = y + height - height * k / divisions;
      c.moveTo(x0, row); c.lineTo(x1, row);
      if (unit === 'V' || k % 2 === 0 || k === divisions) {
        text(c, (min + (max - min) * k / divisions).toFixed(unit === 'V' && dv < 1 ? 1 : 0),
          x0 - 18, row, 25, COLORS.muted, 'right');
      }
    }
    c.stroke(); text(c, unit, 35, y - 18, 25, color);
  }
  grid(vy, vh, 6, vmin, vmax, 'V', COLORS.voltage);
  grid(iy, ih, p.hardened ? 6 : 5, imin, imax, 'µA', COLORS.current);
  if (p.hardened) {
    text(c, 'V', 122, vy - 18, 24, COLORS.voltage);
    text(c, 'P', 160, vy - 18, 24, '#f0a7d2');
  }
  for (let k = 0; k <= 10; k++) {
    text(c, (span * k / 10).toFixed(span < 1 ? 2 : 1), x0 + width * k / 10, 573, 25, COLORS.muted, 'center');
  }
  text(c, 's', 1560, 573, 25, COLORS.muted);
  if (w) {
    function trace(field, clipField, top, height, min, max, color) {
      c.save(); c.beginPath(); c.rect(x0, top, width, height); c.clip();
      c.strokeStyle = color; c.lineWidth = 3;
      c.beginPath();
      w.samples.forEach((s, i) => {
        const v = s[field] ?? (s[clipField] === 'above' ? max : min);
        const x = X(s.tSeconds), y = top + height * (1 - (v - min) / (max - min));
        if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
      });
      c.stroke(); c.restore();
      if (w.samples.some(s => s[clipField])) text(c, 'OVER RANGE', x1 - 12, top + 20, 24, color, 'right');
    }
    trace('voltageV', 'voltageClip', vy, vh, vmin, vmax, COLORS.voltage);
    if (p.hardened) trace('polarizationV', 'polarizationClip', vy, vh, vmin, vmax, '#f0a7d2');
    trace('currentUA', 'currentClip', iy, ih, imin, imax, COLORS.current);
    if (w.status === 'acquiring') {
      const x = X(w.samples.at(-1).tSeconds);
      c.strokeStyle = '#d8e4ea'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(x, vy); c.lineTo(x, iy + ih); c.stroke();
    }
    for (const [id, sample, index] of [['A', cursors.A, p.cursorAIndex], ['B', cursors.B, p.cursorBIndex]]) {
      const x = x0 + width * index / 1000;
      c.strokeStyle = COLORS[id]; c.lineWidth = 2; c.setLineDash([8, 6]);
      c.beginPath(); c.moveTo(x, vy); c.lineTo(x, iy + ih); c.stroke(); c.setLineDash([]);
      text(c, id, Math.max(x0 + 10, Math.min(x1 - 10, x)), vy - 16, 26, COLORS[id], 'center');
      if (sample?.voltageV !== null && sample?.voltageV !== undefined) {
        c.fillStyle = COLORS[id]; c.beginPath();
        c.arc(x, vy + vh * (1 - (sample.voltageV - vmin) / (vmax - vmin)), 5, 0, 2 * Math.PI); c.fill();
      }
    }
  }
  for (const [id, s, left] of [['A', cursors.A, 32], ['B', cursors.B, 818]]) {
    c.fillStyle = '#183043'; c.fillRect(left, 612, 750, 91);
    text(c, id, left + 17, 637, 34, COLORS[id]);
    text(c, `t  ${fmt(s?.tSeconds, 4)} s`, left + 70, 637, 31);
    text(c, `V ${fmt(s?.voltageV, 3)} V`, left + 18, 676, p.hardened ? 29 : 34, COLORS.voltage);
    if (p.hardened) text(c, `P ${fmt(s?.polarizationV, 3)} V`, left + 262, 676, 29, '#f0a7d2');
    text(c, `${fmt(s?.currentUA, 3)} µA`, left + 515, 676, p.hardened ? 29 : 34, COLORS.current);
  }
  tex.texture.needsUpdate = true;
}

export function drawSource(tex, reading) {
  if (!tex) return;
  const c = tex.canvas.getContext('2d'), p = reading.panel;
  c.fillStyle = COLORS.bg; c.fillRect(0, 0, 1000, 356);
  text(c, 'SET CURRENT', 250, 48, 34, COLORS.muted, 'center');
  text(c, 'COMPLIANCE', 750, 48, 34, COLORS.muted, 'center');
  text(c, `${fmt(p.currentSetUA, 3)} µA`, 250, 128, 62, COLORS.ink, 'center');
  text(c, `${fmt(p.complianceV, 3)} V`, 750, 128, 62, COLORS.ink, 'center');
  c.strokeStyle = COLORS.grid; c.beginPath(); c.moveTo(38, 204); c.lineTo(962, 204); c.stroke();
  text(c, p.contact.toUpperCase(), 44, 248, 38);
  text(c, p.regulation === 'CC' ? 'CC' : p.regulation === 'V-LIMIT'
    ? 'CV' : p.regulation === 'BLOCKED' ? 'OFF' : 'OFF',
    44, 311, 34, p.regulation === 'V-LIMIT' ? COLORS.current : COLORS.voltage);
  tex.texture.needsUpdate = true;
}

export function drawAmmeter(tex, reading) {
  if (!tex) return;
  const c = tex.canvas.getContext('2d');
  c.fillStyle = '#112620'; c.fillRect(0, 0, 1000, 220);
  text(c, 'DC', 500, 39, 35, '#bfdfcd', 'center');
  text(c, `${fmt(reading.panel.currentUA, 3)} µA`, 500, 140, 100, '#dbffde', 'center');
  tex.texture.needsUpdate = true;
}
