// Debye camera and optical film comparator. All geometry/travel is in mm, Z up.
const freeze = o => {
 if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); }
 return o;
};
export const F = freeze({
 radius: 57.30, filmWidth: 35, filmThickness: .18, capillaryDiameter: .30,
 divergenceDeg: .08, wavelength: .15406,
 exposureMin: 30, exposureMax: 600, exposurePitch: 30,
 zeroMin: -1, zeroMax: 1, zeroPitch: .10, carriagePitch: 10,
 carriageLimit: Math.floor(Math.PI * 57.30 * 100) / 100,
 magnifications: [1, 2, 4, 8], warmupSeconds: 2, developmentSeconds: 60,
 sampleSpeed: Math.PI, // sealed two-position carousel, radians / s
 viewerWidth: 400, viewerHeight: 160, rasterWidth: 1000, rasterHeight: 400,
 bench: {size: [1220, 660, 32], center: [600, 20, -16]},
 cameraBase: {size: [480, 420, 62], center: [310, 55, 37]},
 camera: {center: [355, 103, 109], floorZ: 81},
 viewer: {size: [550, 440, 92], center: [865, 55, 52]},
 face: {size: [500, 240], center: [865, 125, 99.6]},
 status: {size: [404, 56], center: [310, -29, 69.6]},
 plaque: {size: [418, 58], center: [310, 215, 69.6]},
 controls: {
  power: [165, -111, 71], sample: [261, -111, 71],
  run: [357, -111, 71], process: [453, -111, 71],
  exposure: [675, -91, 102.5], cursor: [802, -91, 102.5],
  zero: [929, -91, 102.5], scale: [1056, -91, 102.5]
 }
});
export const FILM_KNOBS = freeze(['exposure', 'cursor', 'zero', 'scale']);
export const FILM_BUTTONS = freeze(['power', 'sample', 'run', 'process']);
export const FILM_FRONT = freeze({horizontal: 4, vertical: 58, zoom: .94, target: [600, 30, 86]});
const close = (target, zoom, vertical = 82, horizontal = 0) => ({target: [...target], zoom, vertical, horizontal});
export const filmView = () => close(F.face.center, 2.5);
export const cameraView = () => close([326, 104, 106], 3.05, 57, -8);
export const filmConstantsView = () => close(F.plaque.center, 3.0, 85);
export const viewerControlsView = () => close([865, -89, 103], 2.65);
export const exposureControlsView = () => close([310, -61, 71], 3.0);
