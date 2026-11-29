// Painting only: all film pixels below come from the physical exposure model.
import {F} from './debye-geometry.js';
const signed = x => (x < 0 ? '−' : '+') + Math.abs(x).toFixed(2);

export function drawFilmViewer(surface, r) {
 if (!surface) return;
 const c = surface.canvas.getContext('2d'), W = 1250, H = 600;
 c.fillStyle = '#ede9dc'; c.fillRect(0, 0, W, H);
 const text = (str, x, y, size = 24, color = '#24343c') => {
  c.font = `${size}px ${size >= 30 ? 'monospace' : 'sans-serif'}`;
  c.textAlign = 'left'; c.fillStyle = color; c.fillText(str, x, y);
 };
 text(`FILM COMPARATOR   ${r.magnification}×`, 24, 32, 27);
 text(r.film ? `MEM ${r.film.sample}   ${r.film.exposure.toFixed(1)} s` : 'NO DEVELOPED FILM', 842, 32, 24);
 text('R = 57.30 mm', 25, 77, 25);
 text(`s = ${signed(r.s)} mm`, 410, 79, 35, '#9d3426');
 text(`ZERO ${signed(r.zero)} mm`, 918, 76, 23);
 const x0 = 125, y0 = 103, w = F.rasterWidth, h = F.rasterHeight, f = r.film;
 if (f) {
  const image = c.createImageData(w, h);
  for (let i = 0; i < f.grey.length; i++) {
   const v = f.grey[i], j = 4 * i;
   image.data[j] = image.data[j + 1] = image.data[j + 2] = v; image.data[j + 3] = 255;
  }
  c.putImageData(image, x0, y0);
 } else {
  c.fillStyle = '#d3d5cf'; c.fillRect(x0, y0, w, h);
  text('FILM HOLDER EMPTY', x0 + 273, y0 + 207, 31, '#56666a');
 }
 c.strokeStyle = '#65716e'; c.lineWidth = 1; c.strokeRect(x0, y0, w, h);
 const field = F.viewerWidth / r.magnification, left = r.s - field / 2;
 const major = [20, 10, 5, 2][r.scaleIndex], minor = [2, 1, .5, .1][r.scaleIndex];
 const rulerY = y0 + h + 7;
 c.strokeStyle = '#354b50'; c.fillStyle = '#263e43'; c.textAlign = 'center'; c.font = '21px sans-serif';
 for (let i = Math.ceil(left / minor); i <= Math.floor((left + field) / minor); i++) {
  const v = i * minor, x = x0 + (v - left) / field * w, big = Math.abs(v / major - Math.round(v / major)) < 1e-6;
  c.beginPath(); c.moveTo(x, rulerY); c.lineTo(x, rulerY + (big ? 15 : 7)); c.stroke();
  if (big) c.fillText(String(Math.round(v * 10) / 10), x, rulerY + 37);
 }
 const heightMm = F.viewerHeight / r.magnification, zStep = 20 / r.magnification;
 for (let z = -heightMm / 2; z <= heightMm / 2 + 1e-6; z += zStep) {
  const y = y0 + (.5 - z / heightMm) * h;
  c.beginPath(); c.moveTo(x0 - 7, y); c.lineTo(x0, y); c.stroke();
  c.textAlign = 'right'; c.fillText(String(Number(z.toFixed(1))), x0 - 12, y + 7);
 }
 // Equator indices stay outside the film. The hairline has a clear central gap:
 // the actual dark-arc pixels used to locate its z=0 intersection remain visible.
 c.strokeStyle = '#ae4031'; c.lineWidth = 1.3;
 for (const [a, b] of [[y0 - 5, y0 + h / 2 - 7], [y0 + h / 2 + 7, rulerY + 16]]) {
  c.beginPath(); c.moveTo(x0 + w / 2, a); c.lineTo(x0 + w / 2, b); c.stroke();
 }
 for (const x of [x0 - 1, x0 + w + 1]) {
  c.beginPath(); c.moveTo(x, y0 + h / 2); c.lineTo(x + (x < x0 ? -18 : 18), y0 + h / 2); c.stroke();
 }
 text('z / mm', 17, 100, 19); text('s / mm', 1148, 546, 22);
 text(`STAGE ${signed(r.carriage)} mm   |   0.01 mm`, 25, 584, 23);
 text('35 mm FILM  /  TRANSMISSION VIEWER', 684, 584, 24);
 surface.texture.needsUpdate = true;
}

export function drawFilmStatus(surface, r) {
 if (!surface) return;
 const c = surface.canvas.getContext('2d');
 c.fillStyle = '#203239'; c.fillRect(0, 0, 1212, 168);
 c.fillStyle = '#e0ece1'; c.font = '27px sans-serif'; c.textAlign = 'left';
 c.fillText(`${r.power ? (r.ready ? 'Cu READY' : 'Cu WARMING') : 'Cu OFF'}   |   SAMPLE ${r.sample}${r.sampleMoving ? '  MOVING' : ''}`, 23, 36);
 c.fillStyle = '#f6d08c'; c.font = '32px monospace';
 c.fillText(r.processing ? `DEVELOP ${r.processSeconds.toFixed(1)} / 60 s`
  : `EXPOSURE ${r.exposedSeconds.toFixed(1)} / ${r.exposure} s`, 23, 88);
 c.fillStyle = '#c8dfdb'; c.font = '25px sans-serif'; c.fillText(r.status, 23, 139);
 surface.texture.needsUpdate = true;
}
