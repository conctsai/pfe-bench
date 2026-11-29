// Mechanical coordinates and travel are millimetres; z is vertical.
const freeze = o => {
 if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); }
 return o;
};
export const G = freeze({
 passes: 2,
 frequency: {minMHz:20, maxMHz:100, pitchMHz:10, resolutionMHz:.01},
 travel: {minMm:40, pitchMm:20, resolutionMm:.1},
 phase: {resolutionDeg:.1, tauS:.18},
 toleranceRelative:.025,
 layouts: {
  bench: {
   table: {size:[1080,600,26], center:[570,0,-13]},
   cell: {entryX:135, maxMm:440, y:120, axisZ:111, width:100, bottomZ:36, topZ:146},
   meter: {size:[330,270,74], center:[845,-75,49]},
   screen: {size:[282,148], center:[845,-31,88]},
   controls: {frequency:[834,-158,95], power:[730,-160,89], zero:[958,-160,89]},
   drive: [635,116,79],
   legend: [360,-137,3]
  },
  module: {
   table: {size:[870,570,26], center:[570,0,-13]},
   chassis: {size:[710,420,64], center:[570,5,44]},
   cell: {entryX:602, maxMm:240, y:79, axisZ:151, width:100, bottomZ:80, topZ:186},
   meter: {size:[312,312,0], center:[395,6,76]},
   screen: {size:[272,152], center:[397,40,80]},
   controls: {frequency:[399,-106,85], power:[287,-106,83], zero:[503,-106,83]},
   drive: [897,75,123],
   legend: [718,-126,79]
  }
 }
});
export const FRONT = freeze({horizontal:10, vertical:57, zoom:1.10, target:[570,0,65]});
export const layoutFor = state => G.layouts[state.variant];
export const meterView = state => ({horizontal:0, vertical:82, zoom:2.8, target:[...layoutFor(state).screen.center]});
export const cellView = state => {
 const c=layoutFor(state).cell;
 return {horizontal:0, vertical:64, zoom:state.variant==='bench'?1.95:2.8,
  target:[c.entryX+c.maxMm/2,c.y,c.axisZ]};
};
export const scaleView = state => {
 const c=layoutFor(state).cell;
 return {horizontal:0, vertical:82, zoom:state.variant==='bench'?2.1:3.3,
  target:[c.entryX+c.maxMm/2,c.y-77,c.bottomZ+18]};
};
export const legendView = state => ({horizontal:0, vertical:83, zoom:state.variant==='bench'?3.0:3.6, target:[...layoutFor(state).legend]});
