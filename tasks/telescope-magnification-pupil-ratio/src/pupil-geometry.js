// Pupil-ratio apparatus only. Millimetres, Z up, optical axis +X.
export const P = Object.freeze({
  objectiveX: 400, axisY: -25, axisZ: 140, stopOffset: 4,
  lengthMin: 170, lengthMax: 252, lengthPitch: 12,
  apertureMin: 6, apertureMax: 28, aperturePitch: 6,
  viewerMin: 18, viewerMax: 100, viewerPitch: 5,
  diffuseAngle: .018, pointAngle: .00012, focusRelay: 45,
  pupilHalfMM: 10, focusHalfMM: 3,
  monitor: [873, 114, 251], monitorSize: [320, 220]
});
export const PUPIL_FRONT = {
  horizontal: 16, vertical: 24, zoom: 1.4, target: [639, 0, 153]
};

// Swept moving envelopes, not a constant "no collision" flag.
// Deliberate mounting contacts and telescoping axial overlaps are not gaps.
export function movingGaps(lengthMM, viewerMM, apertureMM, screenOffset = 0, diffuserOffset = 0) {
  const e = P.objectiveX + lengthMM;
  return {
    irisOpening: apertureMM / 2,
    irisRim: 22 - apertureMM / 2,
    nestedBarrels: 22 - 21.5,
    eyeToFixedBarrel: e - 12 - 464,
    mainGuideEnd: 680 - (e + 14),
    mainGuideStart: e - 14 - 370,
    screenToEye: viewerMM - 1.5 - 12,
    cameraToEye: viewerMM + 18 - 12,
    viewerGuideStart: viewerMM + 20 - 9 - 22,
    viewerGuideEnd: 140 - (viewerMM + 20 + 9),
    mainBush: 4.4 - 4,
    viewerBush: 3.4 - 3,
    mainNut: 3.5 - 3.1,
    viewerNut: 2.9 - 2.5,
    screenRailBush: 2.6 - 2.2,
    screenRailStart: -25 + screenOffset - 4.5 - (-41),
    screenRailEnd: 42.5 - (-25 + screenOffset + 4.5),
    diffuserRailBush: 3.4 - 3,
    diffuserRailStart: -25 + diffuserOffset - 4.5 - (-54),
    diffuserRailEnd: 64 - (-25 + diffuserOffset + 4.5),
    diffuserToSource: 315 - 1 - 289.5,
    diffuserToObjective: 396 - .35 - (315 + 1)
  };
}
