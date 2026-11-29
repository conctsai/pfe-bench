// All apparatus dimensions are mm; laboratory coordinates are Z-up.
export const G = Object.freeze({
  rodMM: 1200,
  rodRadiusMM: 5,
  rodWidthMM: 12,
  rodMassKg: 0.600,

  xA: -350,
  xB: 350,
  edgeMM: 700,

  fixedXMM: -310,
  fixedMassKg: 1.000,
  fixedRadiusMM: 28,
  massKg: 0.450,
  massRadiusMM: 22,
  massMin: 390,
  massMax: 570,
  massPitch: 20,
  diskThicknessMM: 18,

  amplitudeDeg: 6,
  stepS: 0.001,
  timeResolutionS: 0.001,
  sampleResolutionS: 0.002,
  voltageResolutionV: 0.001,
  expansionPerK: 17e-6,
  gateLeverMM: 150,
  beamWidthMM: 8,
  backlashMM: 1.6,
  rotorMassKg: 3.600,
  rotorInnerMM: 75,
  rotorOuterMM: 110,
  rotorReturnNm: 1.900,
  rotorYMM: -55,
  pinRadiusMM: 24,
  camSlope: 0.06,

  pivotX: 600,
  pivotY: 0,
  pivotZ: 1080,
  standY: 100,
  standPostMM: 30,
  baseTopZ: 50
});

export const flexureRatio = x => ((G.pinRadiusMM + G.camSlope * (x - 480)) / G.pinRadiusMM) ** 2;

export const FRONT = Object.freeze({
  horizontal: 12,
  vertical: 10,
  zoom: 0.48,
  target: Object.freeze([600, 30, 700])
});

export function scaleIndication(x, {zero, gain, curvature}) {
  return zero + gain * x + curvature * ((x - 480) / 90) ** 2;
}

export function physicalGraduation(u, calibration) {
  let lo = 370, hi = 590;
  for (let i = 0; i < 40; i++) {
    const x = (lo + hi) / 2;
    if (scaleIndication(x, calibration) < u) lo = x;
    else hi = x;
  }
  return (lo + hi) / 2;
}
