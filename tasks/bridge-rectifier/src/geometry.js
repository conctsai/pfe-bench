// Native geometry: millimetres, XY faceplates, Z up. Electrical units are SI.
const freeze = o => { if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
export const G = freeze({
 source: {min:4,max:14,pitch:2,resolution:.01,frequencyMin:40,frequencyMax:80,frequencyPitch:10},
 scope: {volts:[.1,.2,.5,1,2,5],timesMs:[.5,1,2,5,10],offsetMin:-20,offsetMax:20,offsetPitch:4,
  divisionsX:10,divisionsY:8,adcBits:10,digits:.01,inputOhm:1e6,acTau:.03},
 tolerances: {dc:.08,ripple:.08},
 links:['d1','d2','d3','d4','cap','load'],
 bench: {size:[1120,660,26],center:[600,10,-13]},
 layouts: {
  bench: {
   source:{center:[235,75,72],size:[215,300,120],top:132},
   circuit:{center:[550,-5,35],size:[350,390,46],top:58},
   scope:{center:[900,65,84],size:[315,340,144],top:156},
   sourceScreen:[235,154,135],scopeScreen:[900,135,159],scopeScreenSize:[276,166],
   circuitCenter:[550,0,61],
   controls:{voltage:[203,15,143],frequency:[281,15,143],power:[235,-43,138],
    volts:[802,-25,167],time:[900,-25,167],offset:[997,-25,167],coupling:[813,-80,162],measure:[892,-80,162],
    d1:[443,52,65],d2:[657,52,65],d3:[443,-32,65],d4:[657,-32,65],cap:[483,-135,65],load:[617,-135,65]},
  },
  module: {
   housing:{center:[600,20,67],size:[810,460,110],top:122},
   sourceScreen:[316,174,125],scopeScreen:[798,104,125],scopeScreenSize:[316,184],
   circuitCenter:[465,-25,127],
   controls:{voltage:[264,49,133],frequency:[264,-41,133],power:[264,-132,128],
    volts:[690,-55,133],time:[798,-55,133],offset:[906,-55,133],coupling:[709,-122,128],measure:[798,-122,128],
    d1:[358,27,131],d2:[572,27,131],d3:[358,-57,131],d4:[572,-57,131],cap:[398,-160,131],load:[532,-160,131]},
  }
 }
});
export const FRONT=freeze({horizontal:8,vertical:59,zoom:1.02,target:[600,20,70]});
export const layout = state => G.layouts[state.variant];
export function scopeView(state) { const p=layout(state).scopeScreen; return {horizontal:0,vertical:83,zoom:2.65,target:[p[0],p[1]-10,p[2]]}; }
export function circuitView(state) { const p=layout(state).circuitCenter; return {horizontal:0,vertical:74,zoom:2.45,target:[p[0],p[1]-30,p[2]+4]}; }
export function sourceView(state) { const p=layout(state).sourceScreen; return {horizontal:0,vertical:80,zoom:3.8,target:[p[0],p[1]-22,p[2]]}; }
