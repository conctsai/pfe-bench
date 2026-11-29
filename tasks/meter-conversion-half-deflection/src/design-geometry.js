// New apparatus only. Lengths are mm, time s, electrical SI except displayed µA.
export const D = Object.freeze({
  driveMax: 1000, drivePitch: 40, fineDrivePitch: .5, nominalSpanV: 6,
  ballastOhm: 1200, ammeterBurdenOhm: 25,
  resistanceStep: .1, fineResistancePitch: 1,
  standardTau: .12, currentStepUA: .1, voltageStepV: .0001,
  omega: 14, damping: .82, needleMin: 0, needleMax: 1.08,
  integrationStep: 1 / 480,
  contactSpacing: 56, padRadius: 5, shoeRadius: 2.5,
  selectorSpeed: 160,
  // Four ganged switch decks. Contact overlap, not a route flag, closes a circuit.
  contactX: 518, contactY: [-241, -223, -205, -187],
  railOffsetY: -8, panelZ: 59.3, contactZ: 60.1, shoeZ: 60.8,
  supply: [270, 25, 38], meter: [580, 30, 41], resistor: [890, 25, 38],
  pivot: [580, 5, 82], dial: [580, 45, 79.3],
  bezel: {left: 467, right: 693, bottom: -38, top: 128, face: 79.3},
});

export const DESIGNS = Object.freeze({
  'half-deflection': Object.freeze({
    variant: 'ammeter', modes: ['direct', 'converted'],
    labels: ['G ONLY', 'G || R'], resistanceMax: 2000, resistancePitch: 100,
    name: 'DC METER BENCH / SHUNT UNIT', range: '1.000 mA',
  }),
  'equal-current': Object.freeze({
    variant: 'voltmeter', modes: ['direct', 'substitute', 'converted'],
    labels: ['G', 'R ONLY', 'G + R'], resistanceMax: 80000, resistancePitch: 2500,
    name: 'DC METER BENCH / TRANSFER UNIT', range: '3.000 V',
  }),
});

export const DESIGN_FRONT = {
  horizontal: 8, vertical: 58, zoom: 1.12, target: [580, -65, 48],
};
export const designMeterView = () => ({horizontal: 0, vertical: 82, zoom: 3.9, target: [580, 42, 79]});
export const designStandardView = () => ({horizontal: 0, vertical: 82, zoom: 3.9, target: [270, 45, 70]});
export const designBoxView = () => ({horizontal: 0, vertical: 82, zoom: 3.9, target: [890, 40, 70]});
export const designWiringView = () => ({horizontal: 0, vertical: 83, zoom: 1.48, target: [580, -65, 56]});
export const designSwitchView = () => ({horizontal: 0, vertical: 82, zoom: 3.4, target: [580, -232, 58]});
