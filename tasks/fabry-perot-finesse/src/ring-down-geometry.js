// Ring-down bench: mm, Z up. Optical evolution uses microseconds, not video frames.
const freeze=o=>{if(o&&typeof o==='object'){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
export const RD=freeze({
 cMmUs:299792.458,n:1.00027,wavelengthNm:1064,mirrorRadiusMm:12.7,rocMm:1000,
 tune:{min:-1,max:1,pitch:.2,quantum:.001,tauS:.025},
 traverse:{min:0,max:600,pitch:60,quantum:.1,speedMmS:100},
 cursor:{min:-5,max:45,pitch:2.5,quantum:.01},
 timebase:{min:0,max:4,pitch:1,quantum:1,values:[.25,.5,1,2,5]},
 trigger:{min:.1,max:.9,pitch:.1,quantum:.01},
 switch:{amplitudeTauUs:.020,offAmplitude:.001}, // cascaded EOM: 60 dB power extinction
 detector:{tauUs:1/(2*Math.PI*10),gateTauUs:1/(2*Math.PI*50),responsivityAPerW:.85,transimpedanceOhm:6800,quantumV:.001,fullScaleV:4},
 samples:1001,toleranceRelative:.06,toleranceAbsolute:.8,
 scope:{width:1680,height:700,plotX:92,plotY:155,plotW:1120,plotH:415,maxV:4},
 ruler:{width:1000,spanMm:600,reticlePxPerMm:40,reticleHalfMm:5},
 table:{size:[1320,750,24],center:[655,0,-12]},
 layout:{
  opticsY:218,axisZ:135,datumX:300,rail:[639,218,27],railSize:[1200,100,24],
  console:[880,-132,82],consoleSize:[740,382,148],top:156,
  screen:[880,-84,160],screenSize:[674,281],
  controller:[272,-131,70],controllerSize:[394,352,128],controllerTop:134,
  lengthScreen:[272,-34,138],lengthScreenSize:[342,102.6],
  tuneScreen:[272,-135,138],tuneScreenSize:[342,63],
  controls:{
   traverse:[158,-238,144],tune:[283,-238,144],drive:[406,-232,143],
   cursor:[601,-276,166],timebase:[716,-276,166],trigger:[832,-276,166],
   arm:[961,-270,165],clear:[1095,-270,165]
  },
  gaugeY:112,gaugeZ:50,
 }
});
export const RD_FRONT=freeze({horizontal:4,vertical:54,zoom:.91,target:[654,0,90]});
export const rdScopeView=()=>({horizontal:0,vertical:82,zoom:1.92,target:[880,-94,161]});
export const rdControlsView=()=>({horizontal:0,vertical:80,zoom:3.0,target:[272,-127,139]});
export const rdLengthView=()=>({horizontal:0,vertical:83,zoom:3.65,target:[272,-34,139]});
export const rdOpticsView=()=>({horizontal:-5,vertical:45,zoom:1.72,target:[580,193,122]});
export const rdRailView=()=>({horizontal:0,vertical:76,zoom:1.80,target:[596,112,51]});
