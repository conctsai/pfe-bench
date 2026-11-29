// Dimensions in mm, Z up. Optical lengths use km; detector power uses µW.
export const G = Object.freeze({
 wavelengthNm:850,
 alignmentMin:-1, alignmentMax:1, alignmentPitch:.2,
 alignmentReduction:20, // Object-side XY travel; 20:1 relay images onto the fiber.
 driveMinDbm:-12, driveMaxDbm:0, drivePitchDb:2,
 sourceTauS:.30, meterTauS:.22,
 commonLossDb:4.80, // Same launch splitter + selected output switch, both arms.
 portMismatchDb:0, // Equalized factory-calibrated arms, uncertainty ±0.01 dB.
 meterRanges:Object.freeze({
  '200':Object.freeze({fullScaleUw:200,quantumUw:.01,digits:2}),
  '20':Object.freeze({fullScaleUw:20,quantumUw:.001,digits:3})
 }),
 attenuationTolerance:.035,
 benchSize:[1100,560,28], benchCenter:[600,10,-14]
});

// Faces are XY panels. Control centers are the exposed knob/button surfaces.
export const LAYOUTS = {
 bench:{
  source:{center:[250,-10,62],size:[220,300,112],top:118},
  router:{center:[595,20,31],size:[390,380,50],top:56},
  meter:{center:[955,-10,72],size:[240,300,132],top:138},
  sourceScreen:[250,50,123], meterScreen:[955,45,143],
  calibration:[595,152,59],
  coils:[[540,32,76],[694,40,72]],
  ports:{input:[420,-36,59],short:[540,-62,59],long:[695,-62,59],output:[770,-36,59]},
  controls:{source:[184,-62,124],drive:[285,-65,126],
   alignX:[208,-123,126],alignY:[293,-123,126],
   route:[595,-124,64],connect:[756,-123,62],range:[955,-79,144]},
  circuit:[595,90,61],
 },
 module:{
  housing:{center:[600,10,68],size:[790,410,124],top:130},
  sourceScreen:[343,96,135],meterScreen:[872,76,135],
  calibration:[600,155,133],
  coils:[[560,44,150],[689,38,156]],
  ports:{input:[437,-41,133],short:[547,-48,133],long:[670,-48,133],output:[754,-41,133]},
  controls:{source:[277,4,136],drive:[368,-1,138],
   alignX:[277,-96,138],alignY:[369,-96,138],
   route:[568,-115,138],connect:[699,-115,136],range:[872,-69,136]},
  circuit:[600,84,135],
 }
};
export const layout = state => LAYOUTS[state.variant];
export const FRONT = {horizontal:8,vertical:53,zoom:1.03,target:[600,10,60]};
const pose=(target,zoom,vertical=78,horizontal=0)=>({target:[...target],zoom,vertical,horizontal});
export const meterView=s=>pose(layout(s).meterScreen,3.5);
export const launchView=s=>pose([layout(s).sourceScreen[0],-32,layout(s).sourceScreen[2]],3.05);
export const pathView=s=>pose([610,-8,s.variant==='module'?145:70],2.05,78);
export const calibrationView=s=>pose(layout(s).calibration,4.1,82);
