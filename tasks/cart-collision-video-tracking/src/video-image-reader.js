// Reference-side visual analysis, not a device tracker. This module accepts
// ONLY the current public-view RGBA raster, a static screen region and a color
// identity. It has no world, camera, frame, target or old-coordinate access.
export function findFiducial(image, region, identity) {
  const {width, height, data} = image ?? {};
  if (!Number.isInteger(width) || !Number.isInteger(height) || data?.length !== 4 * width * height)
    throw Error('A genuine rendered RGBA observation is required');
  if (!['A', 'B'].includes(identity)) throw Error('Unknown visible fiducial color');
  const x0 = Math.max(0, Math.floor(region.left * width));
  const x1 = Math.min(width - 1, Math.ceil(region.right * width));
  const y0 = Math.max(0, Math.floor(region.top * height));
  const y1 = Math.min(height - 1, Math.ceil(region.bottom * height));
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  if (w < 8 || h < 8) throw Error('The visible camera image is too small');
  const mask = new Uint8Array(w * h), queue = new Int32Array(w * h);
  const scale = width / 1280;
  const rgb = (x, y) => {
    const i = 4 * (y * width + x); return [data[i], data[i + 1], data[i + 2]];
  };
  const colored = (r, g, b) => identity === 'A'
    ? b - g > 20 && g - r > 12 && b > 1.2 * r
    : r - g > 25 && r - b > 25 && g > 15;

  // Connected bright regions include the white fiducial annuli. Background,
  // ruler, text and unrelated highlights are rejected by size, surrounding
  // ring color and a real dark center inside the bright component.
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const [r, g, b] = rgb(x, y);
    if (Math.min(r, g, b) > 170 && Math.max(r, g, b) - Math.min(r, g, b) < 40)
      mask[(y - y0) * w + x - x0] = 1;
  }
  const candidates = [];
  let components = 0;
  for (let index = 0; index < mask.length; index++) {
    if (mask[index] !== 1) continue;
    let head = 0, tail = 1, minX = w, maxX = 0, minY = h, maxY = 0, area = 0;
    queue[0] = index; mask[index] = 2;
    while (head < tail) {
      const p = queue[head++], x = p % w, y = Math.floor(p / w);
      area++; minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      for (const n of [x > 0 ? p - 1 : -1, x + 1 < w ? p + 1 : -1,
        y > 0 ? p - w : -1, y + 1 < h ? p + w : -1]) {
        if (n >= 0 && mask[n] === 1) { mask[n] = 2; queue[tail++] = n; }
      }
    }
    components++;
    const bw = maxX - minX + 1, bh = maxY - minY + 1;
    if (area < Math.max(6, 6 * scale * scale) || area > 2500 * scale * scale ||
        bw < 3 * scale || bh < 3 * scale || bw / bh < .2 || bw / bh > 2.5 ||
        area / (bw * bh) < .25) continue;
    let cx = x0 + (minX + maxX + 1) / 2, cy = y0 + (minY + maxY + 1) / 2;
    const rx = bw / 2, ry = bh / 2;
    let weight = 0, sx = 0, sy = 0, darkPixels = 0;
    for (let y = y0 + minY; y <= y0 + maxY; y++) for (let x = x0 + minX; x <= x0 + maxX; x++) {
      if (((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2 > .65 ** 2) continue;
      const [r, g, b] = rgb(x, y), hi = Math.max(r, g, b), lo = Math.min(r, g, b);
      if (hi < 120 && hi - lo < 65) {
        const k = 140 - (r + g + b) / 3;
        weight += k; sx += k * (x + .5); sy += k * (y + .5); darkPixels++;
      }
    }
    if (darkPixels < Math.max(2, 2 * scale * scale) || weight <= 0) continue;
    cx = sx / weight; cy = sy / weight;
    let ring = 0, count = 0;
    for (let y = Math.max(y0, Math.floor(cy - 1.65 * ry)); y <= Math.min(y1, Math.ceil(cy + 1.65 * ry)); y++)
      for (let x = Math.max(x0, Math.floor(cx - 1.65 * rx)); x <= Math.min(x1, Math.ceil(cx + 1.65 * rx)); x++) {
        const rho = ((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2;
        if (rho < .95 ** 2 || rho > 1.6 ** 2) continue;
        count++; if (colored(...rgb(x, y))) ring++;
      }
    const ringFraction = count ? ring / count : 0;
    if (ringFraction < .2) continue;
    candidates.push({x: cx / width, y: cy / height, area, darkPixels, ringFraction,
      score: area * ringFraction});
  }
  candidates.sort((a, b) => b.score - a.score);
  if (!candidates.length)
    throw Error(`No ${identity} white-ring/dark-center fiducial in current rendered pixels (${components} bright components)`);
  const best = candidates[0];
  return {x: best.x, y: best.y, area: best.area, darkPixels: best.darkPixels,
    ringFraction: best.ringFraction, imageWidth: width, imageHeight: height};
}
