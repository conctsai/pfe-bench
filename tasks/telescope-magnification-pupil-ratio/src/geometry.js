// All apparatus dimensions are mm; world coordinates are Z-up.
// Optical axis is +X: objective fixed, eyepiece at objectiveX + lengthMM.
export const G = Object.freeze({
  lengthMin: 86,
  lengthMax: 252,
  lengthPitch: 12,
  apertureMin: 6,
  apertureMax: 28,
  aperturePitch: 6,

  targetStepDeg: 0.25,
  targetHalfCount: 24,
  targetLineWidthDeg: 0.012,
  fieldHalfDeg: 6
});

export const FRONT = {
  horizontal: 18,
  vertical: 25,
  zoom: 1.6,
  target: [630, 0, 130]
};
