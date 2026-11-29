// Optical axis +X; carrier/centering axis +Y; vertical +Z. All lengths mm.
function freeze(o) {
 if (o && typeof o === 'object') {
  Object.values(o).forEach(freeze);
  Object.freeze(o);
 }
 return o;
}

export const G = freeze({
 wavelengthNM: 632.8,
 focalMM: 150,
 inputAmplitude: .6,
 gratingPitch: 8,
 centerPitch: .8,
 centerMin: -8,
 centerMax: 8,
 freqMin: 0,
 freqMax: 72,
 patternSamples: 128,
 carrierPeriods: 4,
 radiusMinMM: 2.2,
 radiusMaxMM: 5,
 sigmaMinMM: .09,
 sigmaMaxMM: .14,
 heightPitch: .8,
 slitHalfHeightMM: 10,

 axisZ: 145,
 filter: [600, 0, 145],
 controller: {position: [405, -133, 39]},
 monitor: {position: [1100, -108, 143]}
});

export const FRONT = freeze({
 horizontal: 18, vertical: 26, zoom: 1.14,
 target: [680, -30, 85]
});

// Renderer-only shape channel: nothing is added to serializable state.
// Shapes contain mesh dimensions, never sigma or a computed cutoff.
const apertureMeshes = new WeakMap();

export function setAperture(state, shape) {
 apertureMeshes.set(state, Object.freeze({...shape}));
}
export function getAperture(state) {
 return apertureMeshes.get(state);
}
export function forgetAperture(state) {
 apertureMeshes.delete(state);
}
