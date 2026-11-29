// Dimensions in mm. Both additions have their own apparatus, not legacy skins.
export const PROTOCOL_FRONT={horizontal:9,vertical:52,zoom:1.01,target:[600,0,64]};
export const P={
 bench:{size:[1160,650,26],center:[600,0,-13]},
 beamStart:[570,181,132],
 metrology:{center:[322,-125,41],size:[490,320,70],top:76},
 analyser:{center:[925,-68,51],size:[450,402,90],top:96},
 dimensionFace:[322,-53,79],settingsFace:[414,-211,79],
 timeFace:[925,47,99],spectrumFace:[925,-101,99],plaque:[295,194,2],
 controls:{length:[145,-149,85],width:[250,-149,85],thickness:[355,-149,85],
  diameter:[250,-149,85],position:[355,-149,85],measure:[491,-149,84],
  power:[140,-246,84],draw:[251,-246,85],latch:[461,-247,84],
  load:[460,-247,84],drive:[250,-246,85],excite:[380,-247,84],
  arm:[761,-239,104],fft:[841,-239,104],band:[919,-239,104],bridge:[742,-28,104],
  cursorCoarse:[1008,-239,105],cursorFine:[1090,-239,105],time:[1108,-31,104],
  coarse:[766,-238,105],fine:[846,-238,105],capture:[926,-238,104],
  cursorA:[1007,-238,105],cursorB:[1090,-238,105],
  gate:[1023,243,93]},
 jaws:{
  length:{min:240,max:480,pitch:10,res:.1},
  width:{min:10,max:36,pitch:2,res:.01},
  thickness:{min:1,max:6,pitch:.5,res:.01},
  diameter:{min:1,max:9,pitch:.5,res:.01}
 },
 springNM:1200,movingMassG:24,drawMaxMM:.8,drawPitchMM:.1,
 forceSampleHz:1024,forceRecordS:4,forceQuantumN:.00001,
 photoSampleHz:2048,photoRecordS:1,photoQuantumV:.001,
 gateSheetMM:.5,gatePitchMM:.1,
 massTravel:{min:250,max:325,pitch:2,res:.1},
 massResolutionG:.01,tolerance:.03
};
const pose=(target,zoom,vertical=77,horizontal=0)=>({target,zoom,vertical,horizontal});
export const protocolDimensionsView=()=>pose([320,-115,84],2.35);
export const protocolApparatusView=()=>pose([767,180,125],2.8,39,12);
export const protocolScopeView=()=>pose([925,-39,102],2.2,80);
export const protocolSpectrumView=()=>pose([925,-143,102],2.9,82);
export const protocolPlaqueView=()=>pose([295,194,4],2.75,83);
export const protocolGateView=()=>pose([957,203,135],4.4,42,14);
export const protocolRootView=()=>pose([555,181,105],4.4,44,12);
