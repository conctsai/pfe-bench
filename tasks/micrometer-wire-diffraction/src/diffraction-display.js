// Camera display transfer only. The sensor retains its full native 16-bit ADU;
// electronic gain, integration and saturation occur in diffraction-physics.js.
import {G} from './diffraction-geometry.js';

export const traceFraction=adu=>Math.max(0,Math.min(1,adu/G.maxADU));

export function lineByte(adu){
 // A black-level-corrected monochrome camera image on an sRGB monitor.
 // IEC 61966-2-1 transfer; not logarithmic scaling or an extrema enhancement.
 const linear=Math.max(0,Math.min(1,(adu-G.darkADU)/(G.maxADU-G.darkADU)));
 const encoded=linear<=.0031308?12.92*linear:1.055*linear**(1/2.4)-.055;
 return Math.round(255*encoded);
}
