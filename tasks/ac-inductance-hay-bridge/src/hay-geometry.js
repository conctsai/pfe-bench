// Hay bridge only. Mechanical coordinates are mm, Z-up; electrical units explicit.
export const H = Object.freeze({
 r2Ohm: 1000, r3Ohm: 1000, sourceRmsV: 1,
 rsMin: 5, rsMax: 260, rsPitch: 10, rsResolution: .1,
 capMin: .0600, capMax: .2200, capPitch: .0100, capResolution: .0001,
 frequencyMin: 800, frequencyMax: 2000, frequencyPitch: 100, frequencyResolution: 1,
 detectorTauS: .15, meterLimitMV: 1000, meterResolutionMV: .01,
 // Four corner nodes of a rectangular bridge, on the trainer's exposed top.
 // A--Zx--B; A--R3--C; B--R2--D; C--Rs--E--Cs--D.
 nodes: Object.freeze({
  A: Object.freeze([575, 210, 49]), B: Object.freeze([1075, 210, 49]),
  C: Object.freeze([575, -145, 49]), D: Object.freeze([1075, -145, 49]),
  E: Object.freeze([825, -145, 49])
 }),
 controls: Object.freeze({
  rs: Object.freeze([705, -155, 70]),
  cap: Object.freeze([945, -155, 70]),
  frequency: Object.freeze([275, -185, 108]),
  power: Object.freeze([175, -205, 105]),
  range: Object.freeze([275, 111, 108]),
  input: Object.freeze([166, 64, 108]),
  specimen: Object.freeze([825, 60, 70]),
  bath: Object.freeze([717, -32, 69]),
  coolant: Object.freeze([925, -32, 69]),
  band: Object.freeze([355, -219, 105])
 }),
 knobRadius: 22, knobEnvelope: 23.5, collarTravelMM:180
});

export const HAY_FRONT = Object.freeze({
 horizontal: 6, vertical: 64, zoom: .98, target: [600, 0, 55]
});
