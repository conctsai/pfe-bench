// Millimetres, Z-up. A single shared geometry for the rendered optical train.
function freeze(o) {
 if (o && typeof o === 'object') {
  Object.values(o).forEach(freeze);
  Object.freeze(o);
 }
 return o;
}
const f = 100, arm = 150, k = 10 * Math.PI / 180;
const dx = arm * Math.sin(k), my = 212 - arm * Math.cos(k), z = 87;

export const G = freeze({
 grooveSpacingNM: 1000000 / 1200,
 halfDeviationDeg: 10,
 focalMM: f, gratingArmMM: arm,
 detectorTauS: .40, detectorApertureRadiusMM: 16,
 launch: {minMM:-12, maxMM:12, pitchMM:.50, separationMM:9, sigmaZMM:.12,
  bodyCenter:[335,30,33], bodySize:[118,102,54],
  control:[335,13,67], readout:[335,62,61.2]},
 scanMin: 6, scanMax: 24, scanPitch: 1.5,
 slitMin: .05, slitMax: .36, slitPitch: .05,
 gainMV: 95,
 hgLines: [
  {lambdaNM: 435.833, strength: .68},
  {lambdaNM: 546.074, strength: 1},
  {lambdaNM: 576.960, strength: .50},
  {lambdaNM: 579.066, strength: .60},
 ],
 bench: {center: [600, 0, -12], size: [1050, 610, 24]},
 housing: {
  center: [600, 130, 73], size: [360, 300, 134],
  wall: 3, feetHeight: 6,
 },
 console: {center: [625, -157, 39], size: [750, 155, 66]},
 grating: {
  center: [600, 212, z],
  width: 28, height: 24, thickness: 3,
  beamDiameter: 14, clearRotationRadius: 18,
  // Optical surface pole; at phi=0 the outward surface normal is -Y.
 },
 mirrors: {
  collimator: [600 - dx, my, z],
  camera: [600 + dx, my, z],
  diameter: 44, thickness: 4,
  kind: 'off-axis-paraboloid', poleToFocusMM: f,
 },
 slits: {
  entrance: {
   center: [520 - dx, my + 60, z],
   across: [.6, .8, 0], beam: [.8, -.6, 0],
  },
  exit: {
   center: [680 + dx, my + 60, z],
   // Positive detector image coordinate for beta-beta0 > 0.
   across: [-.6, .8, 0], beam: [.8, .6, 0],
  },
  jaw: {width: 8, height: 20, depth: 3, bevelMM:.45},
  frame: {width: 30, height: 30, depth: 6, innerWidth: 19, innerHeight: 24},
  sideCover: {innerX:6.5, centerY:-2.2, depth:.6},
  illuminatedHeight: 20,
 },
 sourceCenter: [484 - dx, my + 87, z],
 detectorCenter: [716 + dx, my + 87, z],
 controls: {
  scan: [415, -157, 82], slit: [645, -157, 82],
  source: [290, -120, 79], power: [290, -181, 79],
 },
 readouts: {
  scan: [547, -139, 75.2], signal: [833, -153, 75.9],
  slit: [645, -205, 75.2], source: [290, -83, 75.2],
 },
 calibrationCard: {center: [1003, 171, 1.5], size: [207, 139, 3], surface: [1003,171,3.15]},
});

export const FRONT = freeze({
 horizontal: 10, vertical: 43, zoom: 1.22, target: [605, 8, 51],
});
