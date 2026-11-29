import {G} from './geometry.js';

export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const rad = degrees => degrees * Math.PI / 180;

export function quantize(value, step) {
  return Number((Math.round(value / step) * step).toFixed(10));
}

export function randomSource(seed) {
  let word = seed >>> 0;
  return () => {
    word = (word + 0x6d2b79f5) >>> 0;
    let n = Math.imul(word ^ (word >>> 15), word | 1);
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

export function resistorLimits(variant) {
  return variant === 'voltmeter'
    ? {pitch: G.seriesPitch, max: G.seriesMax}
    : {pitch: G.shuntPitch, max: G.shuntMax};
}

// Ideal resistive nodes driven through the finite Thevenin resistance.
// sourceV and terminalV are volts; returned currents are microamps.
export function circuit(variant, route, sourceV, Rx, Rg) {
  const series = route === 'converted' && variant === 'voltmeter';
  const parallel = route === 'converted' && variant === 'ammeter';
  const loadR = series ? Rg + Rx : parallel ? Rg * Rx / (Rg + Rx) : Rg;
  const totalA = sourceV / (G.sourceR + loadR);
  const terminalV = totalA * loadR;
  const coilA = parallel ? terminalV / Rg : totalA;
  return {terminalV, currentUA: totalA * 1e6, coilUA: coilA * 1e6};
}

// First-order moving coil with mechanical stops. Constant electrical drive
// between actions permits an exact update, including arbitrarily small waits.
export function respond(fraction, coilFraction, seconds) {
  if (seconds === 0) return fraction;
  const alpha = -Math.expm1(-seconds / G.tau);
  return clamp(fraction + (coilFraction - fraction) * alpha,
    0, G.needleMaxFraction);
}

export function conversionResistance(variant, Rg, IgUA) {
  return variant === 'voltmeter'
    ? G.voltTargetV / (IgUA * 1e-6) - Rg
    : Rg * IgUA / (G.ampTargetUA - IgUA);
}

export function within(value, expected, absolute, relative) {
  return Math.abs(value - expected) <= Math.max(absolute, relative * expected);
}
