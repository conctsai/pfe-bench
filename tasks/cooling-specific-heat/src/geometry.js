// All lengths are mm; +Z is up, front is -Y.
function freeze(o) {
  for (const v of Object.values(o))
    if (v && typeof v === 'object') freeze(v);
  return Object.freeze(o);
}

export const G = freeze({
  referenceHeat: 385,                 // J/(kg K)
  area: 0.008,                        // calibrated effective exposed area, m²
  emissivity: 0.68,
  heaterPower: 36,                    // W per independent heater
  thermostatC: 86,
  digits: {temperature: 2, time: 2, mass: 1},

  bench: {center: [600, 20, -14], size: [640, 470, 28]},
  stations: {
    ref: [510, 20, 0],
    sample: [690, 20, 0],
  },

  // Station geometry uses station-local coordinates.
  pedestal: {
    footSize: [82, 82, 12], footCenter: [0, 0, 6],
    stemRadius: 10, stemHeight: 36, stemCenter: [0, 0, 30],
  },
  heatingBase: {radius: 28, height: 16, center: [0, 0, 56]},
  insulator: {radius: 21, height: 2, center: [0, 0, 65]},
  cylinder: {
    radius: 20, height: 44, center: [0, 0, 88],
    boreRadius: 2.4,
  },
  jacket: {
    innerRadius: 20, outerRadius: 21, height: 44,
    center: [0, 0, 88],
  },
  probe: {
    radius: 1.4, bottomZ: 96, topZ: 148,
    collarInnerRadius: 2.4, collarOuterRadius: 4,
    collarHeight: 3, collarCenter: [0, 0, 111.5],
    wireRadius: 1.2,
  },
  massPlate: {center: [0, -31, 12.3], size: [66, 16]},

  meter: {
    center: [600, -120, 24], size: [300, 100, 36],
    displayCenter: [600, -108, 42.4], displaySize: [156, 48],
    calibrationCenter: [600, -155, 42.4],
    calibrationSize: [166, 13],
  },
  controls: {
    heater: {center: [490, -120, 46], radius: 9, height: 6},
    fan: {center: [710, -120, 46], radius: 9, height: 6},
  },

  fan: {
    center: [600, 190, 165], axis: 'y',
    casingInnerRadius: 134, casingOuterRadius: 142, casingDepth: 30,
    rotorRadius: 124, rotorThickness: 4,
    hubRadius: 15, hubDepth: 10,
    grilleOffsetsY: [-18, 18], grilleThickness: 2,
    footCenter: [600, 190, 6], footSize: [112, 64, 12],
    supportCenter: [600, 190, 17.5], supportSize: [28, 28, 11],
  },
  screen: {
    rearCenter: [600, 220, 115], rearSize: [380, 3, 230],
    sideCenters: [[410, 105, 115], [790, 105, 115]],
    sideSize: [3, 230, 230],
  },
});

export const FRONT = freeze({
  horizontal: 14, vertical: 32, zoom: 1.6, target: [600, 0, 105],
});

// Render the cylinder with its axial bore, not as a solid intersecting the probe.
// Core/jacket and heater/insulator contacts are intentional boundary contacts.
// For the Y-axis fan casing: build a Z-axis ring and rotate geometry about X.
// Rotor clearance: 10 mm radial, at least 12 mm axial to stationary surfaces.
