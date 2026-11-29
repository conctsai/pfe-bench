// Sensor rasterizer drafted with gpt-6-astra. Pixel size and PSF fitted locally.
// pinholeRaster.js — no dependencies
const W = 1024, SIZE = 84, DX = SIZE / W;
const BG = 12, EXPOSURE = 4096, SIGMA = 0.15;
const SP = SIGMA / DX, SUPPORT = 4 * SP;

// Morton order keeps quantization-error transport spatially local.
function compactBits(v) {
  v &= 0x55555555;
  v = (v | (v >>> 1)) & 0x33333333;
  v = (v | (v >>> 2)) & 0x0f0f0f0f;
  v = (v | (v >>> 4)) & 0x00ff00ff;
  return (v | (v >>> 8)) & 0x0000ffff;
}

function kernel(c) {
  const lo = Math.ceil(c - SUPPORT);
  const hi = Math.floor(c + SUPPORT);
  const values = [];
  let sum = 0;
  for (let i = lo; i <= hi; i++) {
    const v = Math.exp(-0.5 * ((i - c) / SP) ** 2);
    values.push(v);
    sum += v;
  }
  return {lo, values, sum};
}

export function rasterize(hits) {
  const energy = new Float64Array(W * W);
  for (const h of hits) {
    if (![h.y, h.z, h.weight].every(Number.isFinite) || h.weight < 0)
      throw new Error("Invalid physical hit");
    if (!h.weight) continue;
    // Entire PSF misses the target: its energy is lost, not redistributed.
    const margin = 4 * SIGMA + DX;
    if (Math.abs(h.y) > SIZE / 2 + margin ||
        Math.abs(h.z) > SIZE / 2 + margin) continue;
    const kx = kernel((h.y + SIZE / 2) / DX - 0.5);
    const ky = kernel((SIZE / 2 - h.z) / DX - 0.5);
    // Normalize the complete fixed kernel, BEFORE screen clipping.
    const scale = EXPOSURE * h.weight / (kx.sum * ky.sum);
    for (let j = 0; j < ky.values.length; j++) {
      const row = ky.lo + j;
      if (row < 0 || row >= W) continue;
      for (let i = 0; i < kx.values.length; i++) {
        const col = kx.lo + i;
        if (col >= 0 && col < W)
          energy[row * W + col] += scale * kx.values[i] * ky.values[j];
      }
    }
  }
  const pixels = new Uint8Array(W * W);
  let error = 0;
  for (let k = 0; k < pixels.length; k++) {
    const x = compactBits(k), y = compactBits(k >>> 1);
    const i = y * W + x;
    const value = energy[i] + error;
    const q = Math.floor(value + 0.5);
    error = value - q;
    pixels[i] = Math.min(255, BG + q);
  }
  return {pixels, width: W, height: W};
}

export function imageReading(image) {
  const {pixels: p, width, height} = image;
  if (width !== W || height !== W || p.length !== W * W) return null;
  const border = [];
  for (let y = 0; y < W; y++)
    for (let x = 0; x < W; x++)
      if (x < 2 || y < 2 || x >= W - 2 || y >= W - 2)
        border.push(p[y * W + x]);
  border.sort((a, b) => a - b);
  const background = border[border.length >> 1];
  let sum = 0, sy = 0, sz = 0, second = 0, rim = false;
  for (let row = 0; row < W; row++) {
    const z = SIZE / 2 - (row + 0.5) * DX;
    for (let col = 0; col < W; col++) {
      const v = p[row * W + col];
      if (v === 255) return null; // Saturated measurement.
      const a = Math.max(0, v - background);
      if (!a) continue;
      if (col < 3 || row < 3 || col >= W - 3 || row >= W - 3)
        rim = true;
      const y = (col + 0.5) * DX - SIZE / 2;
      sum += a;
      sy += a * y;
      sz += a * z;
      second += a * (y * y + z * z);
    }
  }
  const flux = sum / EXPOSURE;
  // Contract: incident launched ray weights sum to one.
  // Reject missing energy rather than rewarding a clipped, narrower spot.
  if (rim || Math.abs(flux - 1) > 0.5 / EXPOSURE) return null;
  const centroid = [sy / sum, sz / sum];
  const secondMoment = Math.max(0, second / sum -
    centroid[0] ** 2 - centroid[1] ** 2);
  return {flux, centroid, secondMoment,
          rms: Math.sqrt(secondMoment), background};
}


