// Native geometry: millimetres, XY instrument faces, +Z upward.
const freeze = o => {
 if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); }
 return o;
};
export const G = freeze({
 temperatureK:298.15,
 areaM2:0.0016,                 // 40 × 40 mm active silicon
 cellSizeMM:40, fingerPitchMM:2, busbarOffsetMM:10,
 probe:{offsetX:77,diffuserRadius:11}, // reference at the active-cell Z plane
 emitterZ:{bench:31.5,module:15.5},   // output window in head-local coordinates
 beamHalfAngleRad:.68,
 luxPerWm2:120,                 // calibrated fixed LED spectrum, not universal
 luxMin:0, luxMax:20000, luxPitch:2000,
 loadMin:0, loadMax:240, loadPitch:20, loadQuantum:0.1,
 lampTauS:0.35, meterTauS:0.18, stableAfterS:3.5,
 resolution:{voltageV:0.0001,currentMA:0.001,lux:1,loadOhm:0.1},
 fullScale:{voltageV:1,currentMA:100},
 tolerance:{powerRelative:0.025,powerFloorMW:0.06,loadRelative:0.04,loadFloorOhm:0.8,lux:3},
 base:{size:[1000,540,26],center:[600,0,-13]},
 knob:{radius:23,bottomOffset:6.5,ringTop:5},
 layouts:{
  bench:{
   driver:{center:[280,25],size:[210,290],top:92},
   meter:{center:[870,25],size:[330,290],top:106},
   fixture:{center:[535,60],size:[200,218],top:30},
   screen:[870,62,114], lightScreen:[280,78,100],
   load:[845,-50,116],lamp:[280,-29,102],power:[210,-71,99],
   cell:[535,20,53], lampHead:[535,88,220],
   plate:[600,-213,1]
  },
  module:{
   housing:{center:[600,15],size:[700,360],top:91},
   screen:[765,79,99], lightScreen:[765,-43,99],
   load:[715,-109,101],lamp:[838,-109,101],power:[915,-109,98],
   cell:[421,1,112],lampHead:[421,67,262],
   plate:[421,-130,93.2]
  }
 }
});
export const FRONT = freeze({horizontal:8,vertical:53,zoom:1.13,target:[600,0,90]});
export const layout = state => G.layouts[state.variant];
export function meterView(state) {
 const p=layout(state).screen;
 return {horizontal:0,vertical:82,zoom:3.35,target:[p[0],p[1]-7,p[2]]};
}
export function lightView(state) {
 const p=layout(state).lightScreen;
 return state.variant==='module'
  ?{horizontal:0,vertical:82,zoom:3.8,target:[p[0],p[1]-24,p[2]]}
  :{horizontal:0,vertical:82,zoom:3.35,target:[p[0],10,p[2]]};
}
export function loadView(state) {
 const p=layout(state).load;
 // The module's light display lies between LOAD and its R_L readout: include
 // both screens and the lower control row instead of cropping R_L away.
 return state.variant==='module'
  ?{horizontal:0,vertical:82,zoom:2.45,target:[layout(state).screen[0],-15,p[2]-2]}
  :{horizontal:0,vertical:82,zoom:4.5,target:[p[0],p[1]+14,p[2]-5]};
}
export function cellView(state) {
 const p=layout(state).cell;
 return {horizontal:18,vertical:48,zoom:4.2,target:[p[0],p[1],p[2]]};
}
// Look underneath the fixed head, not through it. The public camera first
// focuses the visible housing; the tilted, downward emitting face is then visible.
export function emitterView(state) {
 const p=layout(state).lampHead;
 return {horizontal:-20,vertical:-18,zoom:4.2,target:[...p]};
}
export function plateView(state) {
 const p=layout(state).plate;
 return {horizontal:0,vertical:85,zoom:3.6,target:[...p]};
}
