// Mechanical dimensions: mm, Z up. Fluid calculations use SI units.
const freeze = o => {
 if (o && typeof o === 'object') {
  Object.values(o).forEach(freeze);
  Object.freeze(o);
 }
 return o;
};

export const G = freeze({
 pressureMinPa: 0,
 pressureMaxPa: 6000,
 pressurePerTurnPa: 500,
 pressureResolutionPa: 1,
 pressureTauS: .8,
 volumeResolutionML: .01,
 timeResolutionS: .1,
 capacityML: 100,
 receiver: {innerRadiusMM:15, wallMM:1.6, headspaceMM:12, baseMM:5},
 reservoir: {innerRadiusMM:27, wallMM:2, heightMM:170, chargeML:300},
 drainRateMLPerS:25,
 timerMaxS: 999.9,
 temperatureC: 20,
 densityKgM3: 998,
 reynoldsLimit: 1800,
 viscosityRelativeTolerance: .04,
 table: {size:[1080,580,28], center:[570,30,-14]},
 knob: {radius:23, centerAboveFace:10, bottomAboveFace:6.5},
 button: {radius:10, height:5, centerAboveFace:7.5},
 tubes: {
  bench: {radiusM:.001, lengthM:.400, entranceMM:180, outletMM:40, outerRadiusMM:4},
  module: {radiusM:.0008, lengthM:.240, entranceMM:120, outletMM:40, outerRadiusMM:3.5}
 },
 // XY control decks. Capillary tap spacing equals the engraved gauge length.
 layouts: {
  bench: {
   source: {center:[240,-15,53], size:[220,250,90], faceZ:99},
   collector: {center:[910,-15,53], size:[230,250,90], faceZ:99},
   pressureScreen:[240,28,105], collectScreen:[910,16,105],
   controls: {pressure:[240,-67,109], collect:[856,-79,106.5], reset:[912,-79,106.5], drain:[968,-79,106.5]},
   tubeStart:[260,182,160], tubeAxis:[1,0,0],
   reservoir:[160,187,112], cylinder:[940,177,100],
   plate:[610,77,44]
  },
  module: {
   housing: {center:[570,10,65], size:[750,430,114], faceZ:123},
   pressureScreen:[315,-52,129], collectScreen:[806,-52,129],
   controls: {pressure:[315,-140,133], collect:[750,-144,130.5], reset:[806,-144,130.5], drain:[862,-144,130.5]},
   tubeStart:[393,107,165], tubeAxis:[1,0,0],
   reservoir:[290,117,172], cylinder:[840,129,145],
   plate:[562,-72,126]
  }
 }
});

export const FRONT = freeze({horizontal:9, vertical:44, zoom:1.12, target:[570,35,95]});
export const layoutFor = state => G.layouts[state.variant];
export const tubeFor = state => G.tubes[state.variant];
