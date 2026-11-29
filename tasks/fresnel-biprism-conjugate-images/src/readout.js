import {G} from './geometry.js';

// Native magnified-field raster and the indicated automatic measurement window.
export const FIELD = Object.freeze({left: 65, width: 1070, window: 1.3});
const fixed = (value, digits) => Number(value.toFixed(digits));
const pixelY = u => G.scanMin + (G.scanMax - G.scanMin) * u / (FIELD.width - 1);

// This is the existing display transfer function, not a new optical sensor law.
export function fieldPixels(pattern, power = true) {
 const p = power ? pattern : [];
 return Array.from({length: FIELD.width}, (_, u) => {
  const q = u / (FIELD.width - 1) * Math.max(0, p.length - 1);
  const i = Math.floor(q), f = q - i;
  const value = p.length ? p[i] * (1 - f) + p[Math.min(i + 1, p.length - 1)] * f : 0;
  return Math.round(255 * Math.pow(Math.max(0, Math.min(1, value)), 1 / 2.2));
 });
}

function fringePositions(pixels) {
 const locations = [];
 for (let lo = 1; lo < pixels.length - 1; lo++) {
  let hi = lo;
  while (hi < pixels.length - 1 && pixels[hi + 1] === pixels[lo]) hi++;
  // Locate the centre of an 8-bit bright plateau, without sub-pixel fitting.
  // The one-beam background is only 136/255 and must not count as a fringe.
  if (hi < pixels.length - 1 && pixels[lo] >= 160 &&
      pixels[lo] > pixels[lo - 1] && pixels[hi] > pixels[hi + 1]) {
   const y = pixelY((lo + hi) / 2);
   if (Math.abs(y) <= FIELD.window) locations.push(fixed(y, 2));
  }
  lo = hi;
 }
 return locations;
}

// Sole numerical indication contract for both the renderer and the reference.
// Raw optical samples remain in state for rendering/physics verification only.
export function meterReading(state) {
 const reading = {
  variant: state.variant,
  power: state.power,
  prismX: fixed(state.prismX, 2),
  screenX: fixed(state.screenX, 2)
 };
 if (state.variant === 'scanner') {
  const value = state.power ? state.photodiode : 0;
  const overload = !Number.isFinite(value) || value < 0 || value > 1;
  return {...reading,
   status: !state.power ? 'OFF' : overload ? 'OL' : 'OK',
   range: {min: 0, max: 1},
   scanY: fixed(state.scanY, 3),
   photodiode: overload ? null : fixed(value, 4)
  };
 }
 const locations = state.power ? fringePositions(fieldPixels(state.pattern)) : [];
 const status = !state.power ? 'OFF' : locations.length < 4 ? 'NO FRINGES' : 'OK';
 return {...reading, status,
  range: {min: -FIELD.window, max: FIELD.window},
  first: status === 'OK' ? locations[0] : null,
  last: status === 'OK' ? locations.at(-1) : null,
  intervals: status === 'OK' ? locations.length - 1 : null
 };
}
