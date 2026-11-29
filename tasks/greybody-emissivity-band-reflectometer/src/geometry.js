// All dimensions in mm; Z is up. Radiating faces and receiver are parallel YZ planes.
const freeze = o => {
 if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); }
 return o;
};
export const G = freeze({
 referenceEmissivity:.995, apertureRadiusMM:22, receiverAreaMM2:16,
 collimatorLengthMM:60, collimatorRadiusMM:14,
 responsivityVPerW:80, temperatureMinC:40, temperatureMaxC:220,
 temperaturePitch:10, temperatureResolutionC:.1,
 distanceMinMM:120, distanceMaxMM:320, distancePitch:20, distanceResolutionMM:1,
 signalResolutionMV:.01, fullScaleMV:199.99,
 blackTauS:30, sampleTauS:42, detectorTauS:1.4,
 emissivityTolerance:.015,
 bench:{size:[1080,620,24], center:[570,35,-12]},
 layouts:{
  bench:{
   sourceFaceX:395, axisY:70, axisZ:175, sourceSpacing:118,
   sourceBase:{size:[200,290,26], center:[335,125,35]},
   heater:{size:[225,220,100], center:[210,-150,62]},
   meter:{size:[248,235,96], center:[886,-105,60]},
   heaterFace:{size:[190,98], center:[210,-101,115]},
   meterFace:{size:[212,100], center:[886,-59,111]},
   controls:{power:[138,-204,120],temperature:[209,-204,123],
    source:[283,-204,120],shutter:[833,-167,116],distance:[930,-167,119]},
   rail:{startX:475,endX:775,centerZ:24},
   initialDistanceMM:240,
   meterView:{horizontal:4,vertical:78,zoom:4.0,target:[886,-62,114]},
   heaterView:{horizontal:0,vertical:78,zoom:4.4,target:[210,-103,118]},
   sourceView:{horizontal:65,vertical:28,zoom:2.7,target:[360,111,160]},
   geometryView:{horizontal:12,vertical:68,zoom:2.2,target:[587,70,122]}
  },
  module:{
   sourceFaceX:360, axisY:100, axisZ:205, sourceSpacing:120,
   housing:{size:[690,430,70], center:[570,30,47]},
   // Readouts are wholly outside the stationary source drum's overhead envelope.
   heaterFace:{size:[194,96], center:[480,-51,85]},
   meterFace:{size:[236,106], center:[720,-48,85]},
   controls:{power:[382,-129,90],temperature:[452,-129,94],
    source:[523,-129,90],shutter:[621,-133,90],distance:[732,-133,94]},
   rail:{startX:440,endX:760,centerZ:97},
   initialDistanceMM:180,
   meterView:{horizontal:0,vertical:78,zoom:4.0,target:[720,-50,88]},
   heaterView:{horizontal:0,vertical:72,zoom:4.3,target:[480,-51,88]},
   sourceView:{horizontal:64,vertical:24,zoom:2.7,target:[335,40,195]},
   geometryView:{horizontal:15,vertical:67,zoom:2.1,target:[555,90,170]}
  }
 }
});
export const FRONT = freeze({horizontal:18,vertical:43,zoom:1.05,target:[570,26,105]});
export const layoutFor = state => G.layouts[state.variant];
