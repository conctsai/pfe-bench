// Mechanical geometry: mm, Z up. Optical displacement: nm; mirror tilt: µrad.
const freeze = o => { if(o && typeof o==='object'){Object.values(o).forEach(freeze);Object.freeze(o);} return o; };
export const G = freeze({
 wavelengthNm:632.8, gapMm:16, refractiveIndex:1,
 scan:{min:0,max:900,pitch:50,quantum:.5,speed:180,preRollS:.05},
 tilt:{min:-30,max:30,pitch:4,quantum:.1},
 pupil:{min:.6,max:2.4,pitch:.2,quantum:.05,standard:1.5},
 cursor:{min:0,max:900,pitch:50,quantum:.5},
 detector:{quantumV:.001,fullScaleV:5,tauS:.004},
 // Encoder aperture averages over 0.5 nm, at a fixed 1 nm sample spacing.
 sampleNm:1, apertureNm:.5, toleranceRelative:.06, toleranceAbsolute:.8,
 scope:{width:1200,height:440,plotX:74,plotY:110,plotW:900,plotH:240,maxV:4},
 table:{size:[1080,630,24],center:[560,0,-12]},
 layouts:{
  bench:{
   opticsY:145,axisZ:117,laserX:175,cavityX:460,detectorX:635,
   rail:[430,145,30], railSize:[690,100,24],
   console:[715,-120,72],consoleSize:[480,270,120],top:132,
   screen:[731,-70,136],screenSize:[372,136],
   controls:{scan:[523,-204,141],tiltX:[337,-144,75],tiltY:[415,-144,75],pupil:[305,-37,75],cursor:[659,-204,141],sweep:[752,-204,140],shutter:[829,-204,140],clear:[908,-204,140]},
   alignmentBox:[360,-100,36],alignmentSize:[185,207,60]
  },
  module:{
   opticsY:126,axisZ:170,laserX:375,cavityX:581,detectorX:757,
   rail:[560,126,123],railSize:[510,96,18],
   console:[560,-17,58],consoleSize:[700,455,104],top:110,
   screen:[599,-61,114],screenSize:[360,137],
   controls:{scan:[405,-188,119],tiltX:[274,-156,119],tiltY:[337,-156,119],pupil:[290,-68,119],cursor:[543,-188,119],sweep:[659,-188,118],shutter:[739,-188,118],clear:[819,-188,118]}
  }
 }
});
export const FRONT = freeze({horizontal:8,vertical:53,zoom:1.12,target:[551,6,76]});
export const layout = state => G.layouts[state.variant];
export function screenView(state){const L=layout(state);return {horizontal:0,vertical:82,zoom:3.0,target:[L.screen[0],L.screen[1]-5,L.screen[2]]};}
// Focus the ray on the front mount's real outer rim, never on empty cavity air.
export function opticsView(state){const L=layout(state);return {horizontal:-14,vertical:32,zoom:3.8,target:[L.cavityX-3,L.opticsY-27,L.axisZ+4]};}
export function controlsView(state){const L=layout(state);const p=L.controls.tiltX;return {horizontal:0,vertical:80,zoom:4.0,target:[p[0]+27,p[1]+47,p[2]-5]};}
