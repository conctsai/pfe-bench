// Mechanical dimensions: mm, Z up. Frequency and torque controls have hard stops.
const freeze = o => {
 if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); }
 return o;
};
export const G = freeze({
 frequency: {min:.20, max:1.40, perTurn:.10, resolution:.001},
 torque: {min:.20, max:1.20, perTurn:.10, resolution:.01, unit:'mN m'},
 encoder:{periods:180,pitchDeg:2,brightWidthDeg:1,trackWidthMM:6,apertureRadialMM:.60,
  apertureA_Deg:.60,apertureB_Deg:.90,offsetA:2.100,spanA:1.160,
  offsetB:2.460,spanB:.880,separationDeg:180,adcQuantumV:.005,fullScaleV:5.12,
  receivers:{A:{darkMicroamp:.010,brightMicroamp:10,referenceV:.940,slopeVPerDecade:2.320/3},
   B:{darkMicroamp:.100,brightMicroamp:10,referenceV:1.580,slopeVPerDecade:.880}}},
 reference:{frequencyHz:.500,amplitudeV:.500},
 frontend:{biasV:2.500,maxStepSeconds:.0001,trimMin:.50,trimMax:1.00,lpNominalTolerance:.20,
  A:{lowR:120000,lowC:1e-6,coupleR:1000000,coupleC:3.3e-6},
  B:{lowR:180000,lowC:1e-6,coupleR:1000000,coupleC:4.7e-6}},
 cursor:{min:0,max:10,perTurn:1,resolution:.01},
 recorder:{sampleSeconds:.01,windowSeconds:10,verticalDivisions:8,
  rangesVPerDiv:[.25,.5,1],centerV:2.5,defaultRange:1},
 // Nonconductive fixed head shell; coordinates use the rotor's local Z axis.
 headHousing:{margin:48,wall:3,front:32,back:-72},
 stopDeg:30,
 steadySeconds:60,
 tolerance: {frequencyHz:.006, QRelative:.05, QAbsolute:.30},
 bench: {size:[1040,540,28], center:[600,20,-14]},
 layouts: {
  bench: {
   label:'BENCH / DT-1',
   base:{size:[355,315,24], center:[400,45,18]},
   wheel:{center:[400,70,228], radius:100, thickness:4, massKg:1.04},
   controller:{size:[300,310,104], center:[820,0,58]},
   face:{center:[820,50,111], size:[264,148]},
   controls:{frequency:[728,-64,115],torque:[824,-64,115],cursor:[916,-64,115],
    power:[703,-126,113],hold:[799,-126,113],range:[902,-126,113],source:[937,-158.3,26]},
   plate:{center:[400,-57,32], size:[307,90]}
  },
  module: {
   label:'MODULE / DT-4',
   base:{size:[660,365,60], center:[600,20,36]},
   wheel:{center:[453,65,218], radius:82, thickness:5, massKg:.90},
   controller:null,
   face:{center:[769,53,67], size:[250,145]},
   controls:{frequency:[665,-60,71],torque:[769,-60,71],cursor:[874,-60,71],
    power:[658,-131,69],hold:[767,-131,69],range:[872,-131,69],source:[914,-18,69]},
   plate:{center:[463,-84,68], size:[282,88]}
  }
 }
});
export const FRONT = freeze({horizontal:9, vertical:36, zoom:1.12, target:[600,20,128]});
export const layoutFor = variant => G.layouts[variant];
export function meterView(state) {
 const p=layoutFor(state.variant).face.center;
 return {horizontal:0,vertical:77,zoom:3.5,target:[p[0],p[1]-17,p[2]+3]};
}
export function wheelView(state) {
 const p=layoutFor(state.variant).wheel.center;
 return {horizontal:0,vertical:8,zoom:2.3,target:[p[0],p[1]-G.headHousing.front,p[2]+12]};
}
export function plateView(state) {
 const p=layoutFor(state.variant).plate.center;
 return {horizontal:0,vertical:80,zoom:3.6,target:[...p]};
}
export function driveView(state) {
 const p=layoutFor(state.variant).wheel.center;
 return {horizontal:180,vertical:14,zoom:2.0,target:[p[0],p[1]-G.headHousing.back,p[2]-20]};
}
export function controlsView(state) {
 const p=layoutFor(state.variant).face.center;
 return {horizontal:0,vertical:80,zoom:2.35,target:[p[0],p[1]-50,p[2]+3]};
}
export function inputPlate(state) {
 const L=layoutFor(state.variant);
 return state.variant==='bench'?{center:[L.face.center[0],-156.3,72],size:[255,68]}:
  {center:[L.face.center[0]-9,-163.8,36],size:[280,55]};
}
export function inputView(state) {
 const p=inputPlate(state).center;
 return {horizontal:0,vertical:12,zoom:state.variant==='module'?4.2:3.4,target:[...p]};
}
