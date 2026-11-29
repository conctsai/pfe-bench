// Native lengths: mm. Z is up; the optical axis runs along +X.
const freeze = o => {
 if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); }
 return o;
};
export const G = freeze({
 voltageMin:0, voltageMax:8, voltagePitch:.5, voltageResolution:.001,
 angleMin:0, angleMax:90, anglePitch:15, angleResolution:.1,
 currentResolution:.001, transmissionResolution:.001,
 sourceTau:.07, directorTau:.24, detectorTau:.10,
 // Buffered optical high-pass; background/Cx are injected after this network.
 opticalCoupling:{resistanceOhm:1e6,capacitanceF:1e-6},
 couplingPlate:{size:[200,106,1.6],center:[674,22,.8]},
 frequencyHz:1000, wavelengthNm:635, temperatureC:25,
 // Fixed input assembly, independent of the specimen RNG. Not a reference input.
 couplingCapacitancePF:330, rmsRangeMV:200, rmsBandwidthHz:1000000,
 outputResolutionMV:.001, logScaleUA:16,
 logScaleMV:2*1.380649e-23*(273.15+25)/1.602176634e-19*1000,
 // Untrimmed cell-output stage, independent of material/initial-state RNG.
 driverGain:1.65, driverLimitV:12, driverCrossoverV:.8,
 // Passive post-analyzer window and finite-load sensor, independent of target RNG.
 receiver:{t1:.8500,t2:.2500,axisDeg:32.00},
 photovoltaic:{loadOhm:22000,shuntOhm:1e9,saturationUA:.0001,capacitancePF:200},
 receiverPlate:{size:[238,106,1.6],center:[425,22,.8]},
 epsilon0:8.8541878128e-12, answerToleranceV:.06,
 thresholds:[.10,.90],
 base:{size:[1120,620,28],center:[600,0,-14]},
 inputAdapter:{size:[126,116,64],center:[1085,-130,38],top:70},
 fixedSupports:{housingSpacer:{radius:7,height:2},railPedestal:{size:[90,64,21],inset:65}},
 plateHeight:84,
 calibrationPlate:{size:[150,94,1.6],center:[934,0,.8]},
 knobRadius:22, knobClearance:1.5,
 opticRadius:33, ringInner:34, ringOuter:44, ringDepth:12,
 layouts:{
  bench:{
   housing:{size:[650,230,92],center:[525,-148,54],top:100},
   face:{size:[280,122],center:[388,-122,103]},
   controls:{drive:[600,-127,111],analyzer:[738,-127,111],
    power:[248,-226,106],low:[333,-226,106],high:[418,-226,106],shutter:[503,-226,106]},
   rail:{left:170,right:1015,y:127,z:30,opticalZ:158},
   optics:{source:225,polarizer:375,cell:555,analyzer:738,detector:965},
   plate:[600,253,1]
  },
  module:{
   housing:{size:[800,470,96],center:[600,0,56],top:104},
   face:{size:[280,122],center:[412,-122,107]},
   controls:{drive:[667,-127,115],analyzer:[819,-127,115],
    power:[268,-215,110],low:[353,-215,110],high:[438,-215,110],shutter:[523,-215,110]},
   rail:{left:270,right:932,y:117,z:111,opticalZ:213},
   optics:{source:320,polarizer:440,cell:574,analyzer:724,detector:885},
   plate:[600,201,243]
  }
 }
});
export const FRONT = freeze({horizontal:10,vertical:55,zoom:1.12,target:[600,0,85]});
export const layoutFor = state => G.layouts[state.variant];
export function meterView(state) {
 const p=layoutFor(state).face.center;
 return {horizontal:0,vertical:80,zoom:3.65,target:[p[0],p[1],p[2]+5]};
}
export function controlsView(state) {
 const L=layoutFor(state), a=L.controls.drive,b=L.controls.analyzer;
 return {horizontal:0,vertical:78,zoom:3.7,target:[(a[0]+b[0])/2,a[1],a[2]]};
}
export function opticsView(state) {
 const L=layoutFor(state);
 return {horizontal:30,vertical:30,zoom:state.variant==='module'?1.8:1.65,
  target:[L.optics.cell,L.rail.y,L.rail.opticalZ]};
}
export function detectorView(state) {
 const L=layoutFor(state);
 return {horizontal:0,vertical:75,zoom:4.7,
  target:[L.optics.detector,L.rail.y-32,L.rail.z+28]};
}
export function constantsView(state) {
 return {horizontal:0,vertical:state.variant==='module'?45:85,
  zoom:state.variant==='module'?1.9:2.7,target:[...layoutFor(state).plate]};
}
// Focus on visible tabletop beside the contact, not an occluded underside.
export function housingSupportView(state) {
 const H=layoutFor(state).housing;
 return {horizontal:55,vertical:8,zoom:4.8,
  target:[H.center[0]+H.size[0]/2+14,H.center[1]-H.size[1]/2-17,0]};
}
export function railSupportView(state) {
 const R=layoutFor(state).rail;
 return {horizontal:55,vertical:12,zoom:4.1,
  target:[R.right-G.fixedSupports.railPedestal.inset,R.y-44,0]};
}
export function calibrationPlateFor(state) {
 return state.variant==='module'
  ?{size:G.calibrationPlate.size,center:[906,-32,layoutFor(state).housing.top+2.8]}
  :G.calibrationPlate;
}
export function calibrationView(state) {
 return {horizontal:0,vertical:84,zoom:5.5,target:[...calibrationPlateFor(state).center]};
}
export function receiverPlateFor(state) {
 return state.variant==='module'
  ?{...G.receiverPlate,center:[676,14,layoutFor(state).housing.top+2.8]}
  :G.receiverPlate;
}
export function receiverView(state) {
 return {horizontal:0,vertical:84,zoom:4.8,target:receiverPlateFor(state).center};
}
export function couplingPlateFor(state) {
 return state.variant==='module'
  ?{...G.couplingPlate,center:[416,14,layoutFor(state).housing.top+2.8]}
  :G.couplingPlate;
}
export function couplingView(state) {
 return {horizontal:0,vertical:84,zoom:4.8,target:couplingPlateFor(state).center};
}
export function inputView() {
 return {horizontal:0,vertical:78,zoom:4.4,target:[1085,-130,76]};
}
export function analyzerView(state) {
 const L=layoutFor(state);
 return {horizontal:65,vertical:22,zoom:4.5,
  target:[L.optics.analyzer,L.rail.y,L.rail.opticalZ]};
}
