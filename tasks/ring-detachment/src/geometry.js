// Mechanical coordinates and travel are in mm; Z points upward.
const freeze = o => {
 if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); }
 return o;
};
export const G = freeze({
 gravity:9.80665, density:998,
 stageMin:-2.5, stageMax:9, stagePitch:.20, stageResolution:.01,
 forceResolution:.01, forceFullScale:100, meterTau:.16,
 gauge:{min:0,max:80,resolution:.001,coarsePitch:2,finePitch:.05,
  lowField:8,highField:1.2,pixels:600,seatX:225,seatHeight:50,
  body:[166,144,62],bodyY:-124,bodyZ:37,screenZ:70.6,
  scopeX:-39,scopeY:-103,encoderX:40,encoderY:-90,
  coarse:[-39,-174,75],fine:[40,-174,75],objective:[40,-133,73]},
 carrier:{capRadius:6,capHeight:3,capZ:51.5,stemRadius:.35,
  seatCapture:1,seatDrop:5,tiltCapture:.5,moveStep:.25},
 // Public measurement allowance includes the local-planar thin-ring approximation.
 toleranceRelative:.03, toleranceAbsolute:.8,
 bench:{size:[920,500,24],center:[600,30,-12]},
 forms:{
  bench:{
   radius:34, wireRadius:.060, stiffness:20, cupRadius:57, cupDepth:32,
   ring:[435,20,185], head:[435,20,293],
   base:[435,30,18], baseSize:[250,235,24],
   meter:[770,-10,67], meterSize:[285,255,110],
   screen:[770,26,123], controls:{stage:[435,-100,45],tare:[713,-86,126],clear:[818,-86,126]},
   color:'#315b66', label:'BENCH · RD-B'
  },
  module:{
   radius:28, wireRadius:.050, stiffness:16, cupRadius:49, cupDepth:30,
   ring:[711,25,175], head:[711,25,283],
   base:[600,20,39], baseSize:[520,275,66],
   meter:[464,10,39], meterSize:[0,0,0],
   screen:[462,45,74], controls:{stage:[711,-86,82],tare:[415,-75,77],clear:[512,-75,77]},
   color:'#676179', label:'MODULE · RD-M'
  }
 }
});
export const FRONT = freeze({horizontal:10,vertical:32,zoom:1.15,target:[555,8,139]});
export const gaugeSeat = state => [G.gauge.seatX,form(state).ring[1],form(state).ring[2]];
export function gaugeView() {
 return {horizontal:0,vertical:78,zoom:5.5,target:[G.gauge.seatX,-124,G.gauge.screenZ]};
}
export function carrierView(state,seat='force') {
 const p=seat==='gauge'?gaugeSeat(state):form(state).ring;
 return {horizontal:12,vertical:8,zoom:5,target:[p[0],p[1],p[2]+G.carrier.capZ]};
}
export function gaugePlateView(state) {
 const p=gaugeSeat(state);
 return {horizontal:0,vertical:72,zoom:8,target:[p[0],p[1]-38,16]};
}
export const form = state => G.forms[state.variant];
export function meterView(state) {
 const p=form(state).screen;
 return {horizontal:0,vertical:77,zoom:3.7,target:[p[0],p[1]-5,p[2]+1]};
}
export function ringView(state) {
 const p=form(state).ring;
 return {horizontal:14,vertical:24,zoom:7.4,target:[p[0],p[1],p[2]-1]};
}
export function stageView(state) {
 const p=form(state).controls.stage;
 return {horizontal:0,vertical:55,zoom:5.1,target:[p[0],p[1]+18,p[2]+1]};
}
export function plateView(state) {
 const p=form(state).screen;
 return {horizontal:0,vertical:78,zoom:4.5,target:[p[0],p[1]+78,p[2]]};
}
