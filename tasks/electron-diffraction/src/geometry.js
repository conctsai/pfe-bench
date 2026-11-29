// Millimetres, Z-up. Beam travels +X; screen coordinates are Y and Z.
export const G = Object.freeze({
  screenDistance: 135,
  screenAngleDeg: 32,
  screenRadius: 44,
  profileSamples: 441,
  kVMin: 2.6,
  kVMax: 5.5,
  kVPitch: .5,
  focusMin: -1,
  focusMax: 1,
  focusPitch: .25,
  cursorPitch: 4
});

export const FRONT = Object.freeze({
  horizontal: 68,
  vertical: 21,
  zoom: 2.2,
  target: Object.freeze([580, -40, 125])
});
