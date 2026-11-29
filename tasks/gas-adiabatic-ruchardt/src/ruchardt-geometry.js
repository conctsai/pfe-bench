// Rüchardt apparatus. All construction dimensions are mm, Z is vertical.
const freeze = o => {
 if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); }
 return o;
};
export const RG = freeze({
 reservoir: {x:0, y:45, radius:80, wall:4, floor:30, height:180, lid:8},
 tube: {bore:16.000, outer:21, bottom:210, top:490, zero:350},
 ball: {diameter:15.995, massG:16.70},
 // Gas-permeable retaining washers: the sphere contacts their inner rims.
 stops: {aperture:12, thickness:2, lowerTop:218, upperBottom:488, restitution:.15},
 launcher: {min:-30, max:30, pitch:1, knob:[91,7,302], latch:[91,7,346]},
 ambient: [-177,12,146],
 plenum: {radius:32, height:200, deadMm3:18000, center:[-116,114,130], valve:[-79,80,234]},
 optics: {head:[-26,-105,350], minDistance:85, maxDistance:160, minPitch:-25, maxPitch:25},
 recorder: {center:[191,-22,142], source:[136,-44,62], arm:[173,-44,62],
  sync:[210,-44,62], timebase:[247,-44,62], cursor:[279,-44,210], live:[279,-44,115],
  quantumV:.0002, responseS:.012, capacity:241, divisions:10, samplesPerDiv:24},
 head: {knob:[-177,5,236], min:-12, max:12, pitch:1, density:998.2},
 gravity:9.80665
});
export const RUCHARDT_FRONT = freeze({
 horizontal:12, vertical:14, zoom:1.43, target:[4,28,239]
});

// The gas occupies the cylinder, the bore up to the ball equator, less the
// lower hemisphere and the lower retaining washer. This is the volume at 0.
export const AREA_M2 = Math.PI * (RG.tube.bore * .0005) ** 2;
export const PLENUM_VOLUME_M3 = (Math.PI*RG.plenum.radius**2*RG.plenum.height+RG.plenum.deadMm3)*1e-9;
const hemisphereMM3 = 2 * Math.PI / 3 * (RG.ball.diameter / 2) ** 3;
const washerMM3 = Math.PI / 4 *
 (RG.tube.bore ** 2 - RG.stops.aperture ** 2) * RG.stops.thickness;
export const EQUILIBRIUM_VOLUME_M3 = (
 Math.PI * RG.reservoir.radius ** 2 * RG.reservoir.height +
 Math.PI * (RG.tube.bore / 2) ** 2 * (RG.tube.zero - RG.tube.bottom) -
 hemisphereMM3 - washerMM3
) * 1e-9;
const rimContactMM = Math.sqrt((RG.ball.diameter / 2) ** 2 - (RG.stops.aperture / 2) ** 2);
export const BALL_LIMITS_MM = freeze({
 min:RG.stops.lowerTop + rimContactMM - RG.tube.zero,
 max:RG.stops.upperBottom - rimContactMM - RG.tube.zero
});
export const MARKS = freeze({
 pitchMm:RG.launcher.pitch,
 referenceHz:5.0000, referenceAmplitudeV:1.0000
});
