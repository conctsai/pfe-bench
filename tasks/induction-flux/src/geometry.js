// Mechanical coordinates and collision diagnostics are in millimetres (Z up).
const freeze = o => { if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
export const G = freeze({
 rail: {min:0, max:180, pitch:20, rodRadius:4, boreRadius:4.25,
  bearingRadius:8, bearingLength:26, rodY:[-90,-60], rodZ:24,
  saddle:[32,50,8], saddleY:-75, saddleZ:36, stopThickness:8},
 coil: {meanX:36, meanY:46, outerX:40, outerY:50, innerX:32, innerY:42,
  thickness:6, z:70},
 pole: {start:75, end:235, halfY:44, lowerTop:60, upperBottom:80, thickness:12,
  backY:57, backDepth:26},
 speed: {min:20, max:120, pitch:20},
 gate: {min:1, max:24, pitch:1},
 sampleS:.005, triggerDelayS:.25, voltageQuantumMV:.01,
 positionQuantumMM:.1, voltageLimitMV:200,
 tolerance: {absoluteUWb:.5, relative:.015},
 // Shared knob: 1.1×1.2 mm radial ridges; cap/pointer Z envelope is 6.5–14.7.
 knob: {radius:15, bottom:6.5, top:14.7, collarTop:5, envelopeRadius:Math.hypot(15.55,.6)},
 button: {radius:9, height:5},
 layouts: {
  bench: {
   base:{size:[850,400,24], center:[600,30,-12]},
   railOrigin:[265,45,18], railBase:{size:[310,200,12],center:[375,24,12]},
   meter:{size:[326,310,76],center:[793,32,44],top:82},
   screen:{center:[793,74,88.2],size:[290,170]},
   controls:{power:[674,-101,82],arm:[732,-101,82],run:[790,-101,82],direction:[848,-101,82],
    input:[848,-48,82],cursor:[790,-48,82],range:[742,-48,82],speed:[898,-33,82],gate:[683,-33,82],position:[489,-80,24]},
   standard:{center:[370,-127,25],size:[220,54]}
  },
  module: {
   base:{size:[720,430,24],center:[600,25,-12]},
   housing:{size:[620,330,64],center:[600,28,38],top:70},
   railOrigin:[352,68,74], railBase:{size:[304,194,12],center:[462,47,80]},
   screen:{center:[763,67,76.2],size:[250,176]},
   controls:{power:[644,-96,70],arm:[697,-96,70],run:[750,-96,70],direction:[803,-96,70],
    input:[811,-44,70],cursor:[752,-44,70],range:[707,-44,70],speed:[864,-44,70],gate:[656,-44,70],position:[560,-81,70]},
   standard:{center:[455,-127,78],size:[220,54]}
  }
 }
});
export const FRONT = freeze({horizontal:10,vertical:53,zoom:1.48,target:[603,26,60]});
export const layoutFor = variant => G.layouts[variant];
export function meterView(state) {
 const p=layoutFor(state.variant).screen.center;
 return {horizontal:0,vertical:80,zoom:3.1,target:[p[0],p[1]-30,p[2]]};
}
export function railView(state) {
 const p=layoutFor(state.variant).railOrigin;
 return {horizontal:-15,vertical:30,zoom:3.8,target:[p[0]+95,p[1]-22,p[2]+53]};
}
export function standardView(state) {
 const p=layoutFor(state.variant).standard.center;
 return {horizontal:0,vertical:80,zoom:5,target:[...p]};
}
