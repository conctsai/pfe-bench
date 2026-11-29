// Mechanical lengths in mm. Beam travels +X; detector rotates towards -Y.
const freeze = object => {
 if (object && typeof object === 'object') { Object.values(object).forEach(freeze); Object.freeze(object); }
 return object;
};
export const G = freeze({
 angleMin: 20, angleMax: 155, anglePitch: 10, angleResolution: .1,
 gateMin: 30, gateMax: 600, gatePitch: 60,
 timeResolution: .1, fluxResolution: .001, // flux display in 10^9 alpha/s
 crossSectionTolerance: .10,
 bench: {size: [1120, 570, 28], center: [600, 25, -14]},
 layouts: {
  bench: {
   base: {size: [470, 460, 32], center: [375, 25, 24]},
   counter: {size: [350, 400, 112], center: [850, 25, 62]},
   chamber: {center: [390, 65], floorZ: 45, rimZ: 102, beamZ: 73, innerR: 157, outerR: 167},
   distanceMm: 120, apertureRadiusMm: 6,
   screen: {size: [310, 130], center: [850, 117, 118.3]},
   plate: {size: [310, 104], center: [850, -8, 118.3]},
   controls: {
    angle: [410, -145, 45], shutter: [220, -145, 43.5],
    power: [722, -112, 121.5], gate: [795, -112, 123],
    run: [890, -112, 121.5], reset: [969, -112, 121.5]
   }
  },
  module: {
   base: {size: [920, 470, 90], center: [600, 25, 53]},
   chamber: {center: [395, 75], floorZ: 103, rimZ: 160, beamZ: 130, innerR: 135, outerR: 145},
   distanceMm: 100, apertureRadiusMm: 5,
   screen: {size: [340, 142], center: [790, 108, 98.3]},
   plate: {size: [340, 86], center: [790, -16, 98.3]},
   controls: {
    angle: [413, -126, 103], shutter: [278, -126, 101.5],
    power: [640, -126, 101.5], gate: [720, -126, 103],
    run: [825, -126, 101.5], reset: [930, -126, 101.5]
   }
  }
 }
});
export const FRONT = freeze({horizontal: 10, vertical: 54, zoom: 1.02, target: [600, 25, 74]});
export const layoutFor = state => G.layouts[state.variant];
// Limiting pin centres are placed so the 8 mm boom is tangent at 20° and 155°.
export const BOOM = Object.freeze({innerMm: 6, outerOffsetMm: 26, halfWidthMm: 4,
 stopRadiusMm: 2.2, stopRadialOffsetMm: 22});
export function stopAnglesFor(state) {
 const radius = layoutFor(state).distanceMm + BOOM.stopRadialOffsetMm;
 const offset = Math.asin((BOOM.halfWidthMm + BOOM.stopRadiusMm) / radius) * 180 / Math.PI;
 return [G.angleMin - offset, G.angleMax + offset];
}
export function detectorPosition(state) {
 const l = layoutFor(state), a = state.angleDeg * Math.PI / 180;
 return [l.chamber.center[0] + l.distanceMm * Math.cos(a),
  l.chamber.center[1] - l.distanceMm * Math.sin(a), l.chamber.beamZ];
}
