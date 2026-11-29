// gmr-ratio/geometry.js — mm, Z-up. Solenoid axis is X.
// coilRadiusMM is the calibrated mean winding radius, not the bore radius.
function freeze(o) {
 Object.values(o).forEach(v => { if (v && typeof v === 'object') freeze(v); });
 return Object.freeze(o);
}

export const G = freeze({
 turnCount: 1100,
 coilLengthMM: 125,
 coilRadiusMM: 42,
 currentMin: -1.6,
 currentMax: 1.6,
 hallAxialOffsetMM: -13,
 currentPitch: .35,
 senseMA: 5,
 coilTauS: .12,
 sensorTauS: .12,
 fieldDecimals: 2,
 voltageDecimals: 2,
 currentDecimals: 3,
 fieldRangeMT: 20,
 voltageRangeMV: 1999.99,

 benchSize: [740, 350, 22],
 benchCenter: [600, 0, -11],
 coilAxis: 'x',
 coilCenter: [600, 60, 155],
 boreRadiusMM: 34,
 bobbinOuterRadiusMM: 37,
 windingInnerRadiusMM: 38,
 windingOuterRadiusMM: 46,
 flangeOuterRadiusMM: 51,
 flangeThicknessMM: 4,
 flangeCenters: [[535.5, 60, 155], [664.5, 60, 155]],
 baseSize: [190, 115, 12],
 baseCenter: [600, 60, 6],
 supportSize: [12, 20, 92],
 supportCenters: [[535.5, 60, 58], [664.5, 60, 58]],

 // Carrier touches the chip underside; probe tip clears its top by .9 mm.
 carrierSize: [170, 14, 1.6],
 carrierCenter: [600, 60, 153.9],
 carrierPostRadiusMM: 3,
 carrierPostLengthMM: 141.1,
 carrierPostCenters: [[520, 60, 82.55], [680, 60, 82.55]],
 sampleSize: [6, 4, .6],
 sampleCenter: [600, 60, 155],
 probeTipSize: [3, 3, .8],
 probeTipCenter: [600, 60, 156.6],
 probeShaftSize: [100, 3, 2],
 probeShaftCenter: [550, 60, 158],

 // Instrument cases lie on the bench; controls face +Z.
 caseSize: [205, 170, 70],
 fieldCaseCenter: [355, -35, 45],
 senseCaseCenter: [845, -35, 45],
 meterSize: [148, 49],
 fieldMeterCenter: [355, -14, 80.2],
 senseMeterCenter: [845, -14, 80.2],
 currentKnobCenter: [338, -83, 85],
 currentKnobRadiusMM: 19,
 fieldButtonCenter: [422, -83, 85],
 senseButtonCenter: [845, -83, 85],
 buttonRadiusMM: 9,
 fieldTerminals: [[335, 35, 81.5], [375, 35, 81.5]],
 senseTerminals: [
  [796, 35, 81.5], [824, 35, 81.5],
  [866, 35, 81.5], [894, 35, 81.5]
 ]
});

export const FRONT = freeze({
 horizontal: 12, vertical: 31, zoom: 1.5, target: [600, 0, 90]
});
