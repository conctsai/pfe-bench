// gravity-efflux only. Mechanical coordinates in mm, Z up; hydraulics use SI.
const freeze=o=>{if(o&&typeof o==='object'){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
const densityBodyMM=(10000-Math.PI*8*(100+30+9)/3-Math.PI*9*12)/(Math.PI*100);
export const E=freeze({
 g:9.80665, temperatureC:20, viscosityRelativeTolerance:.04,
 referenceViscosityPaS:.001002, referenceUncertaintyPaS:.000003,
 bath:{minC:18,maxC:26,perTurnC:1,tauS:18,liquidTauS:7,resolutionC:.1},
 thermometer:{minC:18,maxC:26,divisionC:.2,readingUncertaintyC:.1,mmPerC:16,
  mark18MM:115,stemBottomMM:69,stemTopMM:285,liquidBottomMM:72},
 vacuum:{minPa:2000,maxPa:8000,perTurnPa:1000},
 capillary:{radiusMM:.35,bottomMM:70,topMM:150,lengthM:.080},
 // The discontinuity at 150 is a glass shoulder, not extra capillary length.
 upperProfile:[[70,.35],[150,.35],[150,2],[211,2],[223,5.5],[247,5.5],[259,2],[303,2]],
 receiverProfile:[[70,2],[110,14],[215,14],[230,3],[310,3]],
 marks:{upperMM:274,lowerMM:204,drawMM:294},
 uBend:{radiusMM:2,outerMM:3.2,bendMM:20,straightMM:50,lengthMM:20*Math.PI+50},
 chargeML:40, sourceCapacityML:150, sourceInitialML:120,
 loadRateMLPerS:4, densityRateMLPerS:1,
 density:{volumeML:10,glassMassG:18.640,resolutionG:.001,
  profile:[[0,10],[densityBodyMM,10],[densityBodyMM+8,3],[densityBodyMM+20,3],[densityBodyMM+24,3]],
  markMM:densityBodyMM+20},
 timerResolutionS:.01, timerMaxS:9999.99,
 table:{size:[1040,540,26],center:[530,25,-13]},
 layout:{
  upper:[480,100],receiver:[570,100],
  bath:{center:[560,105],size:[310,190],floorMM:32,rimMM:296,waterMM:284},
  controller:{center:[310,-5,58],size:[178,224,100],faceZ:109},
  bathScreen:[310,47,113],
  timer:{center:[851,-95,58],size:[244,176,100],faceZ:109},
  timerScreen:[851,-61,113],
  balance:[834,127,28],balanceScreen:[834,73,31],densityBottle:[834,151,37],
  sources:{reference:[106,114,8],sample:[182,114,8]},
  loadDeck:[144,-26,29],certificate:[561,-105,6],
  thermometer:[663,73,93],
  controls:{bath:[271,-57,119],vacuum:[350,-57,119],
   'load-ref':[107,-36,57],'load-sample':[181,-36,57],
   draw:[782,-141,116.5],start:[851,-141,116.5],reset:[920,-141,116.5]}
 }
});
export const EFFLUX_FRONT=freeze({horizontal:8,vertical:34,zoom:1.12,target:[530,32,130]});
