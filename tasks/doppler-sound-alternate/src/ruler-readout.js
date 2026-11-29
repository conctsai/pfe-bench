// Pure RGB interpretation. The caller supplies only projections of FIXED
// printed graduations and the fixed scale-side search strip. No scene object,
// trolley coordinate, controller calibration or specimen parameter is used.
export function rgbFingerprint(frame) {
 let h = 0x811c9dc5;
 for (const byte of frame.rgb) h = Math.imul(h ^ byte, 0x01000193) >>> 0;
 return h.toString(16).padStart(8, '0');
}

function validateFrame(frame) {
 if (!frame || !Number.isInteger(frame.width) || !Number.isInteger(frame.height) ||
     frame.width < 1 || frame.height < 1 || !frame.rgb ||
     frame.rgb.length !== frame.width * frame.height * 3 || frame.origin !== 'top-left')
  throw Error('Expected top-left RGB image pixels');
}

function findPointer(frame, band) {
 const {width, height, rgb} = frame;
 const left = Math.max(0, Math.floor(band.left));
 const right = Math.min(width - 1, Math.ceil(band.right));
 const top = Math.max(0, Math.floor(band.top));
 const bottom = Math.min(height - 1, Math.ceil(band.bottom));
 const w = right - left + 1, h = bottom - top + 1;
 if (w < 2 || h < 2) throw Error('Index search strip is outside the image');
 const seen = new Uint8Array(w * h), components = [];
 const chromatic = (x, y) => {
  const p = 3 * (y * width + x), r = rgb[p], g = rgb[p + 1], b = rgb[p + 2];
  return r >= 140 && r - g >= 65 && r - b >= 25 && b >= g * 1.05;
 };
 for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
  const k = (y - top) * w + x - left;
  if (seen[k] || !chromatic(x, y)) continue;
  const queue = [k]; seen[k] = 1;
  let n = 0, sx = 0, sy = 0, weight = 0;
  let minX = x, maxX = x, minY = y, maxY = y;
  for (let i = 0; i < queue.length; i++) {
   const q = queue[i], px = left + q % w, py = top + Math.floor(q / w);
   const p = 3 * (py * width + px), wt = rgb[p] - rgb[p + 1];
   n++; weight += wt; sx += (px + .5) * wt; sy += (py + .5) * wt;
   minX = Math.min(minX, px); maxX = Math.max(maxX, px);
   minY = Math.min(minY, py); maxY = Math.max(maxY, py);
   for (const [dx, dy] of [[-1,0],[1,0],[0,-1],[0,1]]) {
    const nx = px + dx, ny = py + dy;
    if (nx < left || nx > right || ny < top || ny > bottom) continue;
    const j = (ny - top) * w + nx - left;
    if (!seen[j] && chromatic(nx, ny)) { seen[j] = 1; queue.push(j); }
   }
  }
  if (n >= 4 && maxX > minX && maxY > minY)
   components.push({xPx: sx / weight, yPx: sy / weight, pixels: n,
    boundsPx: [minX, minY, maxX, maxY]});
 }
 components.sort((a, b) => b.pixels - a.pixels);
 const found = components[0];
 if (!found) throw Error('No enamel index found in RGB pixels');
 if (components[1]?.pixels > .6 * found.pixels)
  throw Error('Ambiguous enamel indices in RGB pixels');
 const [x0, y0, x1, y1] = found.boundsPx;
 if (x0 <= left || x1 >= right || y0 <= top || y1 >= bottom)
  throw Error('Enamel index is cropped; use a wider public view');
 return found;
}

function observeTick(frame, tick, row) {
 const {width, height, rgb} = frame;
 const x0 = Math.floor(tick.xPx - row.searchRadiusPx);
 const x1 = Math.ceil(tick.xPx + row.searchRadiusPx);
 const y0 = Math.floor(tick.yPx - row.halfHeightPx);
 const y1 = Math.ceil(tick.yPx + row.halfHeightPx);
 if (x0 < 0 || x1 >= width || y0 < 0 || y1 >= height) return null;
 let weight = 0, sx = 0, sy = 0, pixels = 0;
 for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
  const p = 3 * (y * width + x), r = rgb[p], g = rgb[p + 1], b = rgb[p + 2];
  // Dark ink against the pale ruler. All weights come from the image.
  if (r >= 180 || g >= 190 || b >= 200) continue;
  const wt = 210 - (r + g + b) / 3;
  if (wt <= 0) continue;
  weight += wt; sx += (x + .5) * wt; sy += (y + .5) * wt; pixels++;
 }
 if (weight < 35 || pixels < 1) return null;
 return {mm: tick.mm, xPx: sx / weight, yPx: sy / weight,
  inkPixels: pixels, contrastWeight: weight,
  searchCenterPx: [tick.xPx, tick.yPx]};
}

function calibrateRow(frame, row) {
 const ticks = row.ticks.map(t => observeTick(frame, t, row)).filter(Boolean);
 if (ticks.length < 3) throw Error('Fewer than three visible fixed ruler graduations');
 const n = ticks.length;
 const mx = ticks.reduce((s,t) => s + t.mm, 0) / n;
 const my = ticks.reduce((s,t) => s + t.xPx, 0) / n;
 let xx = 0, xy = 0;
 for (const t of ticks) { xx += (t.mm - mx) ** 2; xy += (t.mm - mx) * (t.xPx - my); }
 if (!xx) throw Error('Degenerate ruler calibration');
 const pxPerMm = xy / xx, interceptPx = my - pxPerMm * mx;
 const residualPx = Math.sqrt(ticks.reduce((sum,t) =>
  sum + (t.xPx - interceptPx - pxPerMm * t.mm) ** 2, 0) / n);
 if (!(pxPerMm > 0) || residualPx > 1.25)
  throw Error('Fixed ruler ticks do not support a resolved scale calibration');
 return {name: row.name, pxPerMm, interceptPx, residualPx,
  yPx: ticks.reduce((s,t) => s + t.yPx, 0) / n, ticks};
}

export function readRulerRGB(frame, options) {
 validateFrame(frame);
 const pointer = findPointer(frame, options.pointerBand);
 const rows = options.rows.map(row => calibrateRow(frame, row));
 if (rows.length < 1 || rows.length > 2) throw Error('Expected one or two ruler calibration rows');
 let pxPerMm = rows[0].pxPerMm, interceptPx = rows[0].interceptPx;
 if (rows.length === 2) {
  // For a level X-axis view of a planar scale, both the X intercept and the
  // pixels/mm vary linearly with image Y. Two observed rows rectify the
  // small perspective difference between the index and the ink, without
  // obtaining ANY coordinate of the moving object from geometry.
  const dy = rows[1].yPx - rows[0].yPx;
  if (Math.abs(dy) < 3) throw Error('Ruler calibration rows are unresolved');
  const q = (pointer.yPx - rows[0].yPx) / dy;
  pxPerMm += q * (rows[1].pxPerMm - rows[0].pxPerMm);
  interceptPx += q * (rows[1].interceptPx - rows[0].interceptPx);
 }
 if (options.requireResolution && pxPerMm < 3)
  throw Error('Zoom in: the 1 mm ruler is not yet resolved');
 const rawMm = (pointer.xPx - interceptPx) / pxPerMm;
 const quantumMm = options.quantumMm;
 if (!(quantumMm > 0) || !Number.isFinite(rawMm)) throw Error('Invalid ruler reading');
 return {
  positionMm: Math.round(rawMm / quantumMm) * quantumMm,
  diagnostics: {
   source: frame.source, rgbFingerprint: rgbFingerprint(frame),
   imageSize: [frame.width, frame.height], rgbBytes: frame.rgb.length,
   colorRule: 'R>=140, R-G>=65, R-B>=25, B>=1.05G; connected RGB enamel pixels',
   pointer, rows, pxPerMmAtIndex: pxPerMm,
   rawPixelDerivedMm: rawMm, quantumMm,
   resolved: pxPerMm >= 3
  }
 };
}
