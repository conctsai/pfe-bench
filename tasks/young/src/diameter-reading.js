import {PITCH} from './diameter-geometry.js';
// Native mechanical scale coordinates, also used to pose the engraved thimble.
// The numerical reading here is an author physics/audit oracle ONLY.
// Golden measurement uses diameter-image-reading.js and real rendered pixels;
// no diameter/zero-corrected diameter is printed on the instrument.
export function micrometerScale(m){
 const raw=m.opening+m.zeroError;
 return {edge:45+raw,angle:2*Math.PI*raw/PITCH,raw,reading:Math.round(raw*1000)/1000};
}
export const readMicrometer=m=>micrometerScale(m).reading;
