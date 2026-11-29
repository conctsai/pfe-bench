// Millimetres, Z-up. X is propagation; receiver samples run along Y.
export const G = Object.freeze({
 axisZ: 112,
 apexDeg: .45,
 glassIndex: 1.52,

 prismMin: 140, prismMax: 260, prismPitch: 20,
 screenMin: 500, screenMax: 850, screenPitch: 40,
 scanMin: -3, scanMax: 3, scanPitch: .5,
 patternSamples: 601,

 slitWidth: .030,
 slitHeight: 6,
 prismHalfWidth: 12,
 prismHeight: 32,
 prismEdgeThickness: 1.5,

 // Shared mechanical envelopes. Optical positions denote reference planes,
 // not carriage edges. Prism ridge thickness adds halfWidth*tan(apex).
 carriageLength: 64,
 carriageWidth: 72,
 carriageHeight: 12,
 railStart: -45,
 railEnd: 920,
 railWidth: 52,
 railTop: 18,
 receiverWidth: 84,
 receiverHeight: 84
});

export const FRONT = Object.freeze({
 horizontal: 18,
 vertical: 24,
 zoom: 1.25,
 target: Object.freeze([420, 0, 94])
});
