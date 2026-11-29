// Conjugate-image attachment only. Millimetres; X is the rail, Z is up.
export const C = Object.freeze({
 axisZ:112,
 prismMin:120, prismMax:190, prismPitch:20, prismHalfX:42,
 lensMin:215, lensMax:700, lensPitch:20, lensHalfX:28,
 screenMin:760, screenMax:900, screenPitch:40, screenHalfX:90,
 sourceHalfX:56, clearance:8,
 scanMin:-3, scanMax:3, scanPitch:.5,
 retractMin:0, retractMax:50, retractPitch:10,
 // A symmetric, finite-thickness biconvex lens, not a painted thin disc.
 lensRadius:180, lensIndex:1.52, lensThickness:4,
 glassRadius:16, pupilRadius:14, mountRadius:20,
 slitWidth:.030, prismHalfWidth:12, prismHeight:32,
 fieldMin:-3, fieldMax:3, fieldSamples:1401,
 viewerY:-104, viewerZ:100,
});

export const CONJUGATE_FRONT = Object.freeze({
 horizontal:18, vertical:24, zoom:1.2, target:Object.freeze([420,0,92])
});

export function travel(s,id) {
 const gapPL=C.prismHalfX+C.lensHalfX+C.clearance;
 const gapLE=C.lensHalfX+C.screenHalfX+C.clearance;
 switch(id) {
  case 'prism': return [C.prismMin,Math.min(C.prismMax,s.lensX-gapPL)];
  case 'lens': return [Math.max(C.lensMin,s.prismX+gapPL),Math.min(C.lensMax,s.screenX-gapLE)];
  case 'screen': return [Math.max(C.screenMin,s.lensX+gapLE),C.screenMax];
  case 'scan': return [C.scanMin,C.scanMax];
  case 'retract': return [C.retractMin,C.retractMax];
  default: return null;
 }
}

// The spindle pushes a spring-loaded reticle slide: no lost contact or backlash.
// The thimble edge indexes 0.5-mm sleeve divisions as the spindle advances.
export function micrometerGeometry(scanY) {
 const reading=scanY-C.scanMin;
 const contactY=scanY-12;
 return {reading, contactY, spindleCenterY:contactY-18,
  thimbleCenterY:contactY-45, thimbleEdgeY:contactY-36,
  sleeveZeroY:C.scanMin-48, angle:-2*Math.PI*reading/C.scanPitch};
}
