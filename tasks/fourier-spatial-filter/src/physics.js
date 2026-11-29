import {G} from './geometry.js';

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const INV_SQRT_2PI = 1 / Math.sqrt(2 * Math.PI);

// Absolute approximation error < 8e-8; no random measurement noise.
export function normalCDF(z) {
 if (z === 0) return .5;
 const x = Math.abs(z), t = 1 / (1 + .2316419 * x);
 const tail = INV_SQRT_2PI * Math.exp(-x * x / 2) * t *
  (.319381530 + t * (-.356563782 + t *
   (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
 return z > 0 ? 1 - tail : tail;
}

function normalInterval(lo, hi) {
 // Reflect positive-tail intervals to avoid subtracting values near one.
 return clamp(lo > 0
  ? normalCDF(-lo) - normalCDF(-hi)
  : normalCDF(hi) - normalCDF(lo), 0, 1);
}

export function orderPositionMM(freqPerMM) {
 return G.wavelengthNM * 1e-6 * G.focalMM * freqPerMM;
}

// Normalized amplitude Gaussian, not intensity Gaussian:
// exp(-((u-spot)^2+v^2)/(2*sigma^2)) / (2*pi*sigma^2).
function circleTransmission(radius, offset, sigma) {
 // Integrate over normalized vertical coordinate; exploit vertical symmetry.
 // The omitted two-sided Gaussian tail beyond 8 sigma is < 1.3e-15.
 const end = Math.min(8, radius / sigma), n = 128, h = end / n;
 function integrand(u) {
  const chord = Math.sqrt(Math.max(0, radius * radius - (sigma * u) ** 2));
  const horizontal = normalInterval(
   (-chord - offset) / sigma, (chord - offset) / sigma
  );
  return INV_SQRT_2PI * Math.exp(-u * u / 2) * horizontal;
 }
 let sum = integrand(0) + integrand(end);
 for (let i = 1; i < n; i++) sum += (i % 2 ? 4 : 2) * integrand(i * h);
 return clamp(2 * h * sum / 3, 0, 1);
}

// Integrate the actual Gaussian spectrum over a displaced elliptical opening.
// A common mechanical displacement moves the aperture, not the Fourier orders.
export function ellipseTransmission(shape, spotMM, centerMM, heightMM, sigmaMM) {
 const ry=shape.radiusMM,rz=shape.verticalRadiusMM;
 const cy=centerMM+(shape.offsetYMM??0),cz=heightMM+(shape.offsetZMM??0);
 const lo=Math.max(-8,(-rz+cz)/sigmaMM),hi=Math.min(8,(rz+cz)/sigmaMM);
 if(hi<=lo)return 0;
 const n=192,h=(hi-lo)/n;
 function integrand(z) {
  const u=(sigmaMM*z-cz)/rz;
  const chord=ry*Math.sqrt(Math.max(0,1-u*u));
  return INV_SQRT_2PI*Math.exp(-z*z/2)*normalInterval(
   (cy-chord-spotMM)/sigmaMM,(cy+chord-spotMM)/sigmaMM);
 }
 let sum=integrand(lo)+integrand(hi);
 for(let i=1;i<n;i++)sum+=(i%2?4:2)*integrand(lo+i*h);
 return clamp(h*sum/3,0,1);
}

export function cameraResponse(intensity, camera) {
 return clamp(camera.dark+camera.gain*Math.pow(clamp(intensity,0,1),camera.gamma),0,1);
}

export function srgbByte(v) {
 v=clamp(v,0,1);
 return Math.round(255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055));
}

export function apertureTransmission(shape, spotMM, centerMM, sigmaMM) {
 const offset = spotMM - centerMM;
 if (shape.variant === 'iris')
  return circleTransmission(shape.radiusMM, offset, sigmaMM);
 if (shape.variant === 'slit') {
  const r = shape.halfWidthMM, h = shape.halfHeightMM;
  return normalInterval((-r - offset) / sigmaMM, (r - offset) / sigmaMM) *
   normalInterval(-h / sigmaMM, h / sigmaMM);
 }
 throw Error('Unknown aperture shape');
}

export function orderAmplitudes(freqPerMM, centerMM, shape, sigmaMM, heightMM=0) {
 const d = orderPositionMM(freqPerMM);
 const transmission=spot=>shape.verticalRadiusMM
  ?ellipseTransmission(shape,spot,centerMM,heightMM,sigmaMM)
  :apertureTransmission(shape,spot,centerMM,sigmaMM);
 return {
  dc: transmission(0),plus:transmission(d),minus:transmission(-d)
 };
}

// Narrow Gaussian orders are coherently reconstructed from their integrated
// transmitted amplitudes. White is fixed at the unfiltered source maximum.
export function patternFromOrders({dc, plus, minus}, power = true) {
 const n = G.patternSamples, q = G.inputAmplitude, white = (1 + q) ** 2;
 if (!power) return Array(n).fill(0);
 return Array.from({length: n}, (_, i) => {
  const phi = 2 * Math.PI * G.carrierPeriods * i / n;
  const re = dc + q * .5 * (plus + minus) * Math.cos(phi);
  const im = q * .5 * (plus - minus) * Math.sin(phi);
  return clamp((re * re + im * im) / white, 0, 1);
 });
}

export function sourcePattern(power = true) {
 return patternFromOrders({dc: 1, plus: 1, minus: 1}, power);
}

export function filteredPattern(state, shape, sigmaMM) {
 if (!state.power) return Array(G.patternSamples).fill(0);
 if(state.freqPerMM===0){
  const t=orderAmplitudes(0,state.centerMM,shape,sigmaMM,state.heightMM??0).dc;
  return Array(G.patternSamples).fill(t*t);
 }
 return patternFromOrders(
  orderAmplitudes(state.freqPerMM,state.centerMM,shape,sigmaMM,state.heightMM??0)
 );
}

export function seededRandom(seed) {
 let a = seed >>> 0;
 return () => {
  a = (a + 0x6d2b79f5) >>> 0;
  let x = Math.imul(a ^ (a >>> 15), a | 1);
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
 };
}
