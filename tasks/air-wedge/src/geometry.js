// Mechanical dimensions and encoder positions are in mm; Z is up.
const freeze = o => {
 if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); }
 return o;
};
export const G = freeze({
 wavelengthUm: .5893,             // sodium D-line equivalent, engraved on source
 airIndex: 1.000,
 rail: {min:0, max:100, pitch:2, resolution:.01},
 spacer: {min:55, max:90, pitch:2, resolution:.01},
 focus: {min:-2, max:2, pitch:.25, resolution:.01},
 cursor: {min:-6, max:6, pitch:.5, resolution:.01}, // sensor reticle divisions, not object mm
 camera: {width:720, height:240, fineField:12, wideField:110},
 warmupS: .65,
 tolerance: {absoluteUm:.6, relative:.03},
 plate: {length:104, width:34, thickness:3},
 bench: {size:[1000,580,26], center:[570,15,-13]},
 layouts: {
  bench: {
   base:{size:[480,220,28], center:[450,30,24]},
   specimen:[405,48,65], railY:-13,
   monitor:{size:[250,238,72], center:[835,45,48]},
   screen:[835,76,86], screenSize:[220,126],
   controls:{power:[925,-39,88],mode:[876,-39,88],
    scan:[336,-32,48],focus:[405,-32,48],seat:[639,-28,46],
    spacer:[573,-28,46],cursorA:[769,-39,90],cursorB:[821,-39,90]},
   lamp:[315,117,96]
  },
  module: {
   base:{size:[650,332,80], center:[570,28,49]},
   specimen:[625,102,116], railY:41,
   monitor:null,
   screen:[416,92,92], screenSize:[250,140],
   controls:{power:[302,-68,94],mode:[354,-68,94],
    scan:[631,-68,96],focus:[692,-68,96],seat:[827,-68,94],
    spacer:[764,-68,94],cursorA:[426,-68,96],cursorB:[496,-68,96]},
   lamp:[806,123,142]
  }
 }
});
export const FRONT = freeze({horizontal:10,vertical:56,zoom:1.25,target:[570,20,70]});
export const layout = state => G.layouts[state.variant];
export const screenView = state => ({horizontal:0,vertical:82,zoom:4.1,target:[...layout(state).screen]});
export const specimenView = state => {
 const p=layout(state).specimen;
 return {horizontal:12,vertical:60,zoom:6.3,target:[p[0]+50,p[1],p[2]+8]};
};
export const controlsView = state => ({horizontal:0,vertical:78,zoom:2.65,
 target:state.variant==='bench'?[493,-29,48]:[711,-66,95]});
