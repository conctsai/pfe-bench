// All lengths/positions are mm, Z-up; front-facing surfaces face -Y.
export const G = Object.freeze({
  sourceMax: 6.0,
  sourceR: 1200,
  voltagePitch: 0.25,
  seriesPitch: 2500,
  seriesMax: 80000,
  shuntPitch: 30,
  shuntMax: 800,
  voltTargetV: 3.0,
  ampTargetUA: 1000,
  tau: 0.1,
  needleMaxFraction: 1.08,
  currentStepUA: 0.1,
  terminalStepV: 0.0001,
  sourceStepV: 0.0001,

  rangeLabels: {voltmeter: '3.000 V', ammeter: '1.000 mA'},
  bench: {size: [820, 420, 24], pos: [600, 30, 12]},
  // Case bottoms are Z=30; six-mm feet meet the bench at Z=24.
  source: {
    size: [190, 190, 95], pos: [345, 60, 77.5], frontY: -35,
    display: {pos: [345, -35.4, 102], size: [158, 28]},
    voltage: {pos: [340, -40, 60], radius: 20},
    power: {pos: [410, -40, 57], radius: 9},
    terminals: [[320, 65, 125], [370, 65, 125]]
  },
  meter: {
    size: [200, 160, 200], pos: [600, 85, 130], frontY: 5,
    face: {pos: [600, 4.6, 146], size: [184, 150]},
    pivot: [600, 3.1, 102],
    needleLength: 99, needleThickness: 0.6, counterweightLength: 18,
    scaleRadius: 111, labelRadius: 115,
    angleMin: -50, angleMax: 50, divisions: 100,
    route: {pos: [674, 0, 48], radius: 9},
    terminals: [[565, 100, 230], [635, 100, 230]]
  },
  resistor: {
    size: [180, 190, 75], pos: [850, 60, 67.5], frontY: -35,
    resistance: {pos: [850, -40, 60], radius: 24},
    display: {pos: [850, -35.4, 95], size: [132, 13]},
    terminals: [[810, 65, 105], [890, 65, 105]]
  },
  // Reserved front-bench cable lanes, separate from control sweeps.
  wiring: {laneY: [-95, -135], benchZ: 29, cableRadius: 2}
});

export const FRONT = {
  horizontal: 14, vertical: 27, zoom: 1.25, target: [600, 35, 100]
};
