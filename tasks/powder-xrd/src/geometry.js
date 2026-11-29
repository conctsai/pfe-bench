import {OPTICS} from './transport-geometry.js';
// Mechanical dimensions in mm. The diffraction plane is horizontal; Z is up.
const freeze = o => {
 if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); }
 return o;
};
export const G = freeze({
 motorMin: 20, motorMax: 100, scanMin: 22, scanMax: 98,
 rangePitch: 2, cursorPitch: 20, zeroPitch: .10,
 zeroMin: -1, zeroMax: 1, motorSpeed: 40, settleTime: .025,
 dwells: [.10, .25, .50, 1.00], dwellPitch: 1,
 graphWidth: 640, graphHeight: 220,
 // Changer dimensions; z values below are relative to the fixed beam plane.
 mount: {
  station: 26, carrierRadius: 33, carrierBottom: -18, carrierTop: -17,
  holderRadius: 2, socketRadius: .26, socketBottom: OPTICS.tube.bottomMm, socketTop: -8,
  glassRadius: OPTICS.tube.outerRadiusMm, glassBottom: OPTICS.tube.bottomMm, glassTop: OPTICS.tube.topMm,
  powderRadius: OPTICS.tube.innerRadiusMm, powderBottom: OPTICS.tube.powderBottomMm, powderTop: OPTICS.tube.powderTopMm,
  lidRadius: .35, lidLipBottom: OPTICS.tube.topMm - .2, lidTop: OPTICS.tube.topMm + .2,
  raceInner: 24, raceOuter: 27, raceBottom: -19, raceTop: -18,
  rollerOrbit: 30, rollerAngles: [15, 165, 270], rollerRadius: 3,
  flangeRadius: 4, flangeBottom: -19.4, flangeTop: -19,
  guideTop: -18.1, postRadius: 2, postBottomAboveRing: 8.5
 },
 bench: {size: [1220, 620, 32], center: [600, 20, -16]},
 layouts: {
  bench: {
   chamber: {size: [590, 490, 76], center: [395, 20, 44]},
   console: {size: [430, 470, 104], center: [920, 15, 58]},
   ring: {center: [395, 40, 89], radius: 185, outer: 216, beamZ: 137},
   screen: {size: [384, 256], center: [920, 96, 110.6]},
   controls: {
    start: [784, -94, 115], end: [852, -94, 115], cursor: [920, -94, 115],
    zero: [988, -94, 115], dwell: [1056, -94, 115],
    power: [805, -177, 113], sample: [920, -177, 113], run: [1035, -177, 113]
   },
   plaque: {size: [410, 38], center: [395, -204, 83.5]}
  },
  module: {
   housing: {size: [1000, 520, 126], center: [630, 20, 69]},
   ring: {center: [370, 43, 139], radius: 162, outer: 191, beamZ: 185},
   screen: {size: [384, 256], center: [902, 96, 132.6]},
   controls: {
    start: [766, -94, 137], end: [834, -94, 137], cursor: [902, -94, 137],
    zero: [970, -94, 137], dwell: [1038, -94, 137],
    power: [787, -181, 135], sample: [902, -181, 135], run: [1017, -181, 135]
   },
   plaque: {size: [408, 49], center: [372, -191, 132.5]}
  }
 }
});
export const FRONT = freeze({horizontal: 6, vertical: 57, zoom: .94, target: [600, 24, 88]});
export const KNOBS = freeze(['start', 'end', 'cursor', 'zero', 'dwell']);
export const BUTTONS = freeze(['power', 'sample', 'run']);
