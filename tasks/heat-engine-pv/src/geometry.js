// Geometry: mm, Z-up. Thermodynamic volume: mL.
export const G = Object.freeze({
  volumeMin: 48,
  volumeMax: 99,
  volumePitch: 5,
  pistonAreaMM2: 1400,
  cycleMin: 55,
  cycleMax: 90,
  thermalTauS: 1.5,
  lineThermalTauS: 6,
  mechanicsTauS: 0.35,
  pressureTauS: 1.1,
  referenceSpanMM: 51 * 1000 / 1400,
  takeoffHeightMM: 125,
  oilDensity: 890,
  oilExpansion: 0.0007,
  gravity: 9.80665,
  referenceK: 293.15,
  barrelAlpha: 0.00015,
  bridgeArmOHM: 1000,
  meterInputOHM: 10000,
  platinumA: 0.0039083,
  platinumB: -0.0000005775,
  chamberXMM: 470,
  opticalHeadXMM: 581,
  opticalHeadYMM: -92,
  opticalHeadZMM: 165,
  opticalTargetYMM: -44,
  opticalTargetZMM: 156,
  opticalFlagOffsetMM: 8,
});

// Bore radius = sqrt(1400 / PI) = 21.110 mm.
// Gas-face distance from chamber head = V * 1000 / 1400 mm.
// Piston displacement from its minimum-volume stop:
//   x = (V - 48) * 1000 / 1400 mm.
// Full displacement = 36.429 mm; screw lead = 3.571 mm/revolution.
// Renderer must retain space beyond the gas face for piston thickness
// and end-stop clearance; the initial 48 mL is real chamber volume.

export const FRONT = {
  horizontal: 12,
  vertical: 30,
  zoom: 1,
  target: [600, 0, 100],
};
