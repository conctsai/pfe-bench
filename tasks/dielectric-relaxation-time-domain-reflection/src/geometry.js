// Mechanical dimensions are millimetres; Z points up. Frequencies use kHz.
const freeze = o => {
 if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); }
 return o;
};
export const G = freeze({
 epsilon0: 8.8541878128e-12,
 electrodeRadiusMm: 16,
 sampleRadiusMm: 24.5,
 sampleThicknessMm: 1.2,
 strayPf: 1.80,
 driveVrms: .100,
 frequencyMinKHz: .100,
 frequencyMaxKHz: 1000,
 frequencyQuantumKHz: .001,
 logPitch: .5, // decades per clockwise revolution
 capacitanceQuantumPf: .01,
 conductanceQuantumNS: .1,
 bridgeTimeS: .18,
 readyTimeS: 1.8,
 toleranceRelative: .03,
 toleranceUs: .5,
 mechanics: {
  gapMin: 0, gapMax: 12, gapPitch: 1,
  lowerTop: 12, electrodeThickness: 2,
  lidRadius: 26, lidTop: 20.7,
  postOffset: 59, postRadius: 5,
  beamBottom: 72, beamTop: 78,
  shaftRadius: 3, bearingInner: 4,
  liftKnobZ: 97, liftKnobRadius: 16,
  knobBottom: -3.5, knobTop: 4.7,
  frequencyKnobRadius: 22,
  buttonRadius: 9, buttonHeight: 5
 },
 bench: {size:[1100,600,26], center:[600,0,-13]},
 layouts: {
  bench: {
   source: {center:[290,65,64], size:[245,245,116], top:124},
   bridge: {center:[870,65,79], size:[300,280,146], top:154},
   sourceScreen: {center:[290,112,128.1], size:[206,83]},
   bridgeScreen: {center:[870,112,158.1], size:[264,139]},
   fixture: {center:[565,-90,12], size:[200,188,24], top:24},
   plaque: {center:[870,-156,3], size:[296,110]},
   controls: {frequency:[302,-6,128.5], power:[210,-6,126.5]},
   terminals: {source:[355,-31,126], high:[758,-39,156], low:[802,-39,156], guard:[846,-39,156]}
  },
  module: {
   housing: {center:[600,50,80], size:[650,340,148], top:156},
   bridgeScreen: {center:[432,107,160.1], size:[264,150]},
   fixture: {center:[774,55,162], size:[212,246,12], top:168},
   plaque: {center:[585,-215,3], size:[340,112]},
   controls: {frequency:[443,-44,160.5], power:[337,-44,158.5]},
   terminals: {source:[519,-64,158], high:[587,-64,158], low:[630,-64,158], guard:[673,-64,158]}
  }
 }
});
export const FRONT = freeze({horizontal:12, vertical:54, zoom:1.10, target:[600,0,86]});
export const layoutFor = variant => G.layouts[variant];
export function fixtureOrigin(variant) {
 const f = layoutFor(variant).fixture;
 return [f.center[0], f.center[1], f.top];
}
