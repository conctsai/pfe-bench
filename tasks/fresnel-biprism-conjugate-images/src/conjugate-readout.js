import {C,micrometerGeometry} from './conjugate-geometry.js';

export const fieldY=i=>C.fieldMin+(C.fieldMax-C.fieldMin)*i/(C.fieldSamples-1);
const fixed=(v,n)=>Number(v.toFixed(n));

// The very same 8-bit optical strip is painted in the eyepiece and mirrored
// to the reference. No fitted peaks, focus coordinates or source parameters.
export function eyepiecePixels(pattern,power=true) {
 return pattern.map(v=>power?Math.round(255*Math.pow(1-Math.exp(-2*Math.max(0,v)),1/2.2)):0);
}
export function conjugateReading(s) {
 const reading=fixed(micrometerGeometry(s.scanY).reading,3);
 const sleeve=Math.floor((reading+1e-8)/C.scanPitch)*C.scanPitch;
 return {
  variant:'conjugate-images', power:s.power, status:s.power?'ON':'OFF',
  mode:s.lensShift===0?'IMAGES':s.lensShift===C.retractMax?'FRINGES':'TRANSIT',
  prismX:fixed(s.prismX,2), lensX:fixed(s.lensX,2), screenX:fixed(s.screenX,2),
  lensShift:fixed(s.lensShift,2),
  micrometer:{reading,sleeve,division:fixed((reading-sleeve)/.01,1)},
  field:{min:C.fieldMin,max:C.fieldMax,
   reticle:(s.scanY-C.fieldMin)/(C.fieldMax-C.fieldMin)*(C.fieldSamples-1),
   pixels:eyepiecePixels(s.pattern,s.power)}
 };
}
