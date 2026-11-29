// This geometry is exclusive to instrument.variant="optical-lever".
export const OPT = Object.freeze({
 mirrorX: -430, mirrorY: 100, anchorZ: 50,
 rodRadiusMm: 5, capRadiusMm: 8,
 coldLiftMm: .35, footSeparationMm: 60,
 minLiftMm: -1, maxLiftMm: 2, leverWeightN: .18,
 distanceMinMm: 800, distanceMaxMm: 1200, distancePerTurnMm: 50,
 targetTravelTurns: .75,
 scaleMinMm: -10, scaleMaxMm: 100,
 scaleMinorMm: 1, scaleReadMm: .2, distanceReadMm: 1,
});
export const OPTICAL_FRONT = Object.freeze({
 horizontal: -14, vertical: 22, zoom: .86, target: [70, 70, 255],
});

export function opticalLayout(L0mm, baselineMm, distanceMm) {
 const pivotZ = OPT.anchorZ + L0mm - OPT.coldLiftMm;
 const rodX = OPT.mirrorX - baselineMm;
 const screenX = OPT.mirrorX + distanceMm;
 return {
  rodX, pivotZ, screenX,
  pivot: [OPT.mirrorX, OPT.mirrorY, pivotZ],
  screen: [screenX, OPT.mirrorY, pivotZ],
  scaleFace: [screenX - .05, OPT.mirrorY, pivotZ - 45],
  lengthPlate: [rodX + 26, -16, 29.1],
  baselinePlate: [rodX + 26, 22, 29.1],
  distanceIndex: [screenX, -58, 29.2],
  console: [-225, -85, 55],
  temperatureFace: [-251, -85, 82.2],
  targetPivot: [-172, -83, 88],
  powerPivot: [-306, -91, 86],
 };
}

// Render transforms and mechanical constraints share these endpoints. The
// mirror's optical centre is on the line between the two rear knife tips.
export function opticalGeometry(L0mm, b, D, actualLengthMm, contact, footSeparationMm=OPT.footSeparationMm) {
 const p = opticalLayout(L0mm, b, D);
 return {
  rod: {radius: OPT.rodRadiusMm, length: actualLengthMm,
   centre: [p.rodX, OPT.mirrorY, OPT.anchorZ + actualLengthMm / 2]},
  cap: {radius: OPT.capRadiusMm, thickness: 2,
   centre: [p.rodX, OPT.mirrorY, OPT.anchorZ + actualLengthMm - 1]},
  rearFeet: [-1, 1].map(sign => [OPT.mirrorX,
   OPT.mirrorY + sign * footSeparationMm / 2, p.pivotZ]),
  thirdFoot: [OPT.mirrorX + contact.footX, OPT.mirrorY, contact.footZ],
  mirror: {centre: p.pivot, angleRad: contact.thetaRad, width: 32, height: 28},
  screen: {centre: p.screen, distanceMm: D},
 };
}

export const opticalViews = {
 dimensions: s => ({horizontal: 0, vertical: 80, zoom: 6.5,
  target: [opticalLayout(s.sample.referenceLengthMm, s.calibration.baselineMm, s.controls.distanceMm).lengthPlate[0], 3, 29.2]}),
 lever: s => {
  const p = opticalLayout(s.sample.referenceLengthMm, s.calibration.baselineMm, s.controls.distanceMm);
  return {horizontal: 50, vertical: 42, zoom: 8,
   target: [...p.pivot]};
 },
 temperature: () => ({horizontal: 0, vertical: 82, zoom: 9, target: [-251, -85, 82.2]}),
 heater: () => ({horizontal: 0, vertical: 75, zoom: 4.6, target: [-225, -85, 82.2]}),
 distance: s => ({horizontal: 0, vertical: 82, zoom: 5,
  target: [OPT.mirrorX + s.controls.distanceMm, -55, 29.2]}),
 ruler: s => ({horizontal: -90, vertical: 0, zoom: 4.8,
  target: opticalLayout(s.sample.referenceLengthMm, s.calibration.baselineMm, s.controls.distanceMm).scaleFace}),
 spot: s => ({horizontal: -90, vertical: 0, zoom: 12,
  target: [OPT.mirrorX + s.controls.distanceMm - .05, OPT.mirrorY,
   opticalLayout(s.sample.referenceLengthMm, s.calibration.baselineMm, s.controls.distanceMm).pivotZ - s.readout.scale.spotMm]}),
};
