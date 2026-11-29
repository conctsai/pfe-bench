// All geometry is in mm, Z-up. Electrical units are explicit in field names.
export const G = Object.freeze({
 r2: 1000,
 r3: 100,
 frequencyHz: 600,
 sourceRmsV: 1,
 r4Min: 250,
 r4Max: 1400,
 capMin: .20,
 capMax: 2.50,
 r4Pitch: 80,
 capPitch: .20,
 r4Resolution: 1,
 capResolution: .002,
 detectorTauS: .12,
 meterLimitMV: 250,
 meterResolutionMV: .1,

 // Optional fixed expanded-null analog scale: no additional control required.
 analogKneeMV: .5,
 analogHalfAngleDeg: 65,
 analogTicksMV: Object.freeze([
  -250, -50, -10, -2, -.5, -.1, 0, .1, .5, 2, 10, 50, 250
 ])
});

export const FRONT = Object.freeze({
 horizontal: 10,
 vertical: 57,
 zoom: 1.1,
 target: [600, 30, 70]
});
