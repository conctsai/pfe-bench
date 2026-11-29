// Z-up, millimetres. All collision and optical dimensions are shared here.
export const FRONT = Object.freeze({
  horizontal: 12,
  vertical: 23,
  zoom: 1.25,
  target: [0, 0, 88],
});

function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

export const geometries = freeze({
  units: 'mm',

  rail: {
    minX: -450,
    maxX: 450,
    topZ: 62,
    width: 96,
    depth: 28,
    // minX/maxX are the inward faces of the end stops.
    stopThickness: 12,
    stopHeight: 35,
    feetX: [-350, 350],
    footY: [-62, 62],
  },

  cart: {
    ids: ['cart-a', 'cart-b'],
    body: {
      length: 88,
      width: 72,
      height: 24,
      bottomZ: 62.4,
    },
    bumper: {
      thickness: 3,
      width: 54,
      height: 14,
      centerZ: 75,
    },
    // Body half-length 44 + bumper thickness 3.
    halfContactLength: 47,
    centerSeparation: 94,
    centerLimits: [-403, 403],
    airGapMM: 0.4,
    flag: {
      offsetX: 0,
      width: 20,
      thickness: 2,
      bottomZ: 98,
      height: 38,
      mastWidth: 4,
      mastBottomZ: 86.4,
    },
  },

  launcher: {
    seatCenterX: -315,
    seatedRearFaceX: -362,
    pad: { thickness: 5, width: 24, height: 14, centerZ: 75 },
    parkedY: -82,
    springFreeLengthMM: 220,
    springSolidLengthMM: 40,
    springRadiusMM: 11,
    maxCompressionMM: 75,
    compressionPerClockwiseTurnMM: 10,
    defaultCompressionMM: 60,
    housing: {
      size: [258, 60, 42],
      position: [-491, 0, 43],
    },
    launchControl: [-407, -66, 77],
    springControl: [-505, -58, 67],
  },

  gates: {
    // The main beam measures blockage time. The second beam determines
    // direction from edge order, not from a private velocity readout.
    beamOffsetX: [0, 2],
    beamZ: 116,
    innerHalfWidth: 44,
    postWidth: 12,
    topZ: 151,
    positions: [
      { id: 'gate-left', x: -165 },
      { id: 'gate-right', x: 190 },
    ],
  },

  timer: {
    position: [70, -185, 32],
    size: [242, 136, 52],
    screenSize: [202, 82],
    resetControl: [158, -225, 62],
    flagWidthPrintedMM: 20,
    clockTickS: 0.00001,
    timerResolutionMS: 0.1,
    velocityResolutionMPS: 0.001,
    recordsPerGate: 4,
  },

  air: {
    enabled: true,
    supplyGaugeKPa: 18,
    hoseRailConnection: [380, 48, 46],
  },

  controls: ['launch', 'reset', 'spring', 'cart-a', 'cart-b'],
});

/**
 * Shared longitudinal contact envelopes.
 * The cocked launcher is a real additional left stop for A. Its pad parks
 * laterally clear of both carts after use.
 */
export function cartLimits(state, index) {
  const [lo, hi] = geometries.cart.centerLimits;
  return [
    index === 0 && state.launch.phase === 'cocked'
      ? geometries.launcher.seatCenterX
      : lo,
    hi,
  ];
}

/** Actual envelope penetration; suitable for use by a renderer's audit. */
export function contactPenetration(state) {
  const [a, b] = state.carts;
  const [aLo, aHi] = cartLimits(state, 0);
  const [bLo, bHi] = cartLimits(state, 1);
  return Math.max(
    0,
    aLo - a.x,
    a.x - aHi,
    bLo - b.x,
    b.x - bHi,
    geometries.cart.centerSeparation - (b.x - a.x),
  );
}
