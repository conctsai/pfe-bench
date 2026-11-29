// All mechanical dimensions are mm; Z is up. Housing bottoms allow 6 mm feet.
const freeze = o => {
 if (o && typeof o === 'object') {
  Object.values(o).forEach(freeze);
  Object.freeze(o);
 }
 return o;
};

export const G = freeze({
 temperatureK: 298.15,
 voltageMin: -.75,
 voltageMax: .55,
 voltagePitch: .10,
 sourceResistorOhm: 220,
 sourceTauS: .12,
 meterTauS: .12,
 heater: {maxW: .0005, pitchW: .0001},
 polarization: {resistanceOhm: 1e6, capacitanceF: 6e-6},
 optical: {
  emitterSize: [32, 20], emitterHeight: 165, powerMW: 600,
  receiverSize: [14, 5], receiverHeight: 38,
  shutterSize: [44, 34, 2], shutterHeight: 102,
  travelMM: 48, pitchMM: 10, transmission: .08
 },
 calibration: {
  voltageV: .5, currentA: {nA: 15000e-9, uA: 1500e-6},
  referenceK: 298.15, gainDriftPerK: .00025,
  voltageDriftPerK: .00006,
  currentDriftA: {nA: .8e-9, uA: .08e-6},
  rtdR0: 100, rtdAlpha: .00385
 },
 voltageResolutionV: .0001,
 ranges: {
  nA: {
   fullScaleA: 20000e-9, resolutionA: 1e-9,
   burdenOhm: 10000, scale: 1e9, digits: 0, unit: 'nA'
  },
  uA: {
   fullScaleA: 2000e-6, resolutionA: .1e-6,
   burdenOhm: 100, scale: 1e6, digits: 1, unit: 'µA'
  }
 },
 bench: {size: [1120, 500, 32], center: [600, 30, -16]},
 knob: {radius: 20, length: 7, clearance: 1},
 button: {radius: 9, height: 5, travel: 1},
 terminal: {radius: 7, height: 12},
 wireRadius: 1.3,

 // Face rectangles lie in XY; their third coordinate is the exposed top.
 layouts: {
  bench: {
   source: {size: [230, 220, 106], center: [295, 35, 59]},
   meter: {size: [230, 220, 106], center: [905, 35, 59]},
   fixture: {size: [250, 150, 24], center: [600, 0, 18]},
   sourceFace: {size: [190, 80], center: [295, 75, 112.2]},
   meterFace: {size: [190, 94], center: [905, 72, 112.2]},
   controls: {
    bias: [295, -24, 116.5],
    power: [220, -24, 114.5],
    range: [905, -24, 114.5]
   },
   specimen: {kind: 'glass-axial', center: [600, 0, 42]},
   // Kelvin pairs connect to each continuous axial lead, outside the body.
   force: [[515, 0, 42], [685, 0, 42]],
   sense: [[545, 0, 42], [655, 0, 42]]
  },
  module: {
   housing: {size: [520, 280, 110], center: [600, 30, 61]},
   fixture: {size: [200, 110, 12], center: [735, 42, 122]},
   meterFace: {size: [210, 104], center: [480, 63, 116.2]},
   controls: {
    bias: [440, -55, 120.5],
    power: [375, -55, 118.5],
    range: [515, -55, 118.5]
   },
   specimen: {kind: 'hermetic-axial', center: [735, 42, 140]},
   force: [[650, 42, 140], [820, 42, 140]],
   sense: [[680, 42, 140], [790, 42, 140]]
  }
 },
 specimens: {
  'glass-axial': {
   axis: 'x', bodyLength: 18, bodyRadius: 3,
   leadRadius: .45, leadSpan: 170, bandWidth: 2
  },
  'hermetic-axial': {
   axis: 'x', bodyLength: 9, bodyRadius: 2.2,
   leadRadius: .4, leadSpan: 170, bandWidth: 1
  }
 }
});

export const FRONT = freeze({
 horizontal: 12, vertical: 48, zoom: 1.05, target: [600, 25, 65]
});
