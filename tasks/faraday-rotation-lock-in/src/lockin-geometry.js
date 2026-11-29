// The AC apparatus is separate from both released DC layouts. Dimensions mm.
const freeze=o=>{if(o&&typeof o==='object'){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
export const AC=freeze({
 frequencyHz:137,driverTauS:.08,meterTauS:.12,
 coil:{length:220,radius:32,turns:2000,sampleLength:100,outerRadius:43},
 current:{min:0,max:3,perTurn:.25,resolution:.001},
 analyzer:{min:0,max:180,perTurn:10,resolution:.01},
 phase:{min:-180,max:180,perTurn:30,resolution:.01},
 tau:{min:.1,max:3,perTurn:.2,resolution:.001},
 knobRadius:23,buttonTravel:.7,
 layout:{
  base:{size:[1180,680,26],center:[600,10,-13]},
  driver:{size:[330,280,86],center:[230,-145,49]},
  receiver:{size:[650,280,86],center:[790,-145,49]},
  faceZ:94,rail:{size:[1060,68,28],center:[600,180,28]},
  axis:[590,180,152],sourceX:160,polarizerX:272,splitterX:380,analyzerX:840,detectorX:1030,
  fieldScreen:[230,-83,100.2],dcScreen:[588,-79,100.2],xyScreen:[809,-79,100.2],settingsScreen:[1010,-79,100.2],
  controls:{current:[150,-204,104],power:[260,-204,101.5],reverse:[333,-204,101.5],
   analyzer:[600,-204,104],phase:[809,-204,104],tau:[1010,-204,104]},
  plate:{size:[300,64],center:[590,73,43.3]}
 }
});
export const LOCKIN_FRONT=freeze({horizontal:8,vertical:53,zoom:.91,target:[600,0,92]});
const pose=(target,zoom,vertical=76,horizontal=0)=>({target:[...target],zoom,vertical,horizontal});
export const lockinViews={
 overview:()=>structuredClone(LOCKIN_FRONT),
 readout:()=>pose([790,-125,99],2.15),
 xy:()=>pose([809,-79,100.2],4.55),
 driver:()=>pose([230,-127,99],3.1),
 calibration:()=>pose(AC.layout.plate.center,4.05,79),
 optics:()=>pose([612,184,150],2.15,32,-38),
 rotor:()=>pose([840,180,152],5.7,27,-62),
 controls:()=>pose([591,-176,99],1.52,80),
 reference:()=>pose([440,-312,77],3.4,71)
};
