// All lengths mm; global Z is up. Assembly coordinates are rotated +cantDeg
// about X, then translated by frame.origin. Viewing ports face local -Y.
function freeze(o) {
 if (o && typeof o === 'object') {
  Object.values(o).forEach(freeze);
  Object.freeze(o);
 }
 return o;
}

export const G = freeze({
 prismIndex: 1.72,
 wavelengthNm: 589.3,
 thetaMin: 47,
 thetaMax: 70,
 thetaPitch: 2,                  // legacy nominal gain; tangent-drive pitch is specified below
 focusMin: -1,
 focusMax: 1,
 focusPitch: .25,
 fieldHalfDeg: 2.4,
 patternSamples: 241,
 answerTolerance: .003,

 // Ideal separable-power objective; moving principal/pupil plane, FIXED image.
 // Meridional line foci differ. Screen scale uses a fixed 60-mm datum,
 // NOT either focal length or an invariant-magnification assumption.
 focusTravelMm: 8,              // displacement magnitude at |focus| = 1
 relayFocalLengthMm: 60,        // fixed screen/exposure calibration length
 objectiveFocalXmm: 66,
 objectiveFocalYmm: 54,
 objectiveDatumZMm: 50,
 imagePlaneZMm: 110,
 viewingFocalLengthMm: 16,
 apparentFieldZMm: 132.1,
 pupilSigmaMm: 3,               // one-coordinate RMS of EACH pupil region
 pupilOffsetMm: 12,             // opposed horizontal centres; lens radius 37 mm
 pupilReferenceSigmaMm: 6,      // original aperture/exposure reference, not a fit
 focusedSigmaDeg: .016,
 sourceRadiance: .5,            // uniform incident sample-side radiance
 scaleStep: .001,
 encoderStepDeg: .01,

 // Two sealed transverse lanes on one extruded prism; a sliding slit selects
 // illumination, not the answer or a precomputed optical image.
 referenceIndex: 1.3330,
 laneWidthMm: 12,
 lanePitchMm: 18,
 slitWidthMm: 6,
 selectorMinMm: 0,
 selectorMaxMm: 18,
 selectorPitchMm: 6,

 // Fine screw and 60 mm lever of the relay's kinematic zero mirror.
 zeroMinMm: -1,
 zeroMaxMm: 1,
 zeroPitchMm: .25,
 mirrorLeverMm: 60,
 zeroLeverThicknessMm: 1.2,
 zeroBallRadiusMm: 1,
 zeroNominalDegPerTurn: .48,

 // Principal-plane alignment of the rigid prism/illumination cradle.
 rollMinDeg: -25,
 rollMaxDeg: 25,
 rollPitchDeg: 2,
 cradleLiftMm: 18,

 // Calibrated spring coupling and input-referred dry bearing torque.
 driveStiffnessNmPerRad: .128,
 driveHoldingTorqueNm: .050,
 driveCoilRadiusMm: 11,
 driveWireRadiusMm: .69,
 driveCoilTurns: 4,
 driveCoilLengthMm: 24,

 // Tangent drive: linear screw guide offset from the optical output pivot.
 tangentPitchMm: 2,
 tangentOffsetMm: 50,
 tangentDatumDeg: 30,
 tangentSlotLengthMm: 70
});

export const FRONT = freeze({
 horizontal: 18,
 vertical: 24,
 zoom: 1.6,
 target: [600, 0, 135]
});
