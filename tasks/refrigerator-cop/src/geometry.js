// Mechanical dimensions in mm. Faces are horizontal XY planes, Z is up.
const freeze=o=>{if(o&&typeof o==='object'){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
// The stock hardware knob has a 7 mm grip. Set its axis height from the
// actual stationary collar top plus a 1 mm axial running clearance.
const FACEPLATE_THICKNESS=1.6;
const KNOB_MOUNT={radius:14,length:3,centerAbovePanel:FACEPLATE_THICKNESS+1.5,gripLength:7,axialClearance:1};
const knobZ=top=>top+KNOB_MOUNT.centerAbovePanel+KNOB_MOUNT.length/2
 +KNOB_MOUNT.gripLength/2+KNOB_MOUNT.axialClearance;
export const G=freeze({
 drive:{min:0,max:4,pitch:.25,step:.01,unit:'A'},
 heater:{min:0,max:20,pitch:1,step:.01,unit:'V'},
 contact:{min:0,max:12,pitch:1,step:.01,unit:'mm'},
 knobRadius:22, dialRadius:35, buttonRadius:9,knobMount:KNOB_MOUNT,
 faceplateThickness:FACEPLATE_THICKNESS,
 scanner:{center:[110,25,37],size:[104,290,62],top:68,
  controls:{selector:[110,105,knobZ(68)],meterMode:[110,12,knobZ(68)],sample:[110,-79,72]}},
 thermal:{linkWidth:44,linkThickness:4,clampThickness:2.5,coldOuterHalfWidth:68,
  coldBenchCore:[28,24],coldModuleCore:[60,60,9],
  baseThickness:{bench:6,module:4},finThickness:{bench:1.5,module:1}},
 tolerances:{temperatureC:.10,currentA:.015,driftKMin:.012,copRelative:.04,copAbsolute:.05},
 bench:{size:[1110,570,24],center:[600,5,-12]},
 layouts:{
  bench:{
   enclosure:{center:[340,0,64],size:[340,350,92],top:110},
   screen:{center:[340,43,112],size:[294,166]},
   plate:{center:[837,-143,25],size:[362,110]},
   controls:{drive:[264,-111,knobZ(110)],heater:[416,-111,knobZ(110)],
    coolerPower:[211,-111,114],heaterPower:[469,-111,114]},
   cold:[714,77,24],hot:[932,77,24],coldRadius:66,
   hotSize:[150,152,64],bridge:[823,77,98],
   thermalFoot:{center:[824,76,12],size:[408,224,24]}
  },
  module:{
   enclosure:{center:[600,25,47],size:[850,420,70],top:82},
   screen:{center:[386,60,84],size:[294,178]},
   plate:{center:[799,-113,84],size:[360,126]},
   controls:{drive:[310,-122,knobZ(82)],heater:[463,-122,knobZ(82)],
    coolerPower:[253,-122,86],heaterPower:[520,-122,86]},
   cold:[703,85,84],hot:[910,85,84],coldRadius:65,
   hotSize:[150,144,57],bridge:[806.5,85,143],
   thermalFoot:{center:[806,83,83],size:[386,206,2]}
  }
 }
});
export const FRONT=freeze({horizontal:10,vertical:55,zoom:1.02,target:[595,10,75]});
export const layout=state=>G.layouts[typeof state==='string'?state:state.variant];
const pose=(target,zoom,vertical=77,horizontal=0)=>({target:[...target],zoom,vertical,horizontal});
export const meterView=state=>state.hardening?pose([280,25,80],2.35,80):pose(layout(state).screen.center,3.65);
export const calibrationView=state=>pose(
 [state.variant==='module'?386:340,state.variant==='module'?180:150,layout(state).enclosure.top+2],3.8,80);
export const controlsView=state=>{
 const L=layout(state),a=L.controls.drive,b=L.controls.heater;
 return pose([(a[0]+b[0])/2,a[1]+4,L.enclosure.top+2],4.2,80);
};
export const thermalView=state=>{
 const L=layout(state);
 return pose([L.bridge[0],L.bridge[1],L.bridge[2]+30],2.8,44,14);
};
export const scannerView=()=>pose([110,25,70],3.9,80);
export const standardsView=()=>pose([380,222,29],3.05,89);
export const contactView=state=>pose([layout(state).cold[0],-73,54],3.9,70);
export const linkView=state=>{
 const B=layout(state).bridge;
 return pose([B[0]-30,B[1]+6,B[2]+8],6,80);
};

// Clearances use the real dial-ring/button radii and housing outline, not
// projected hit boxes. The renderer uses these same coordinates and radii.
export function mechanicalClearance(variant){
 const L=layout(variant),E=L.enclosure, entries=Object.entries(L.controls);
 let between=Infinity,edge=Infinity;
 const radius=id=>id.endsWith('Power')?G.buttonRadius:G.dialRadius;
 for(let i=0;i<entries.length;i++){
  const [id,p]=entries[i],r=radius(id);
  edge=Math.min(edge,E.size[0]/2-Math.abs(p[0]-E.center[0])-r,
   E.size[1]/2-Math.abs(p[1]-E.center[1])-r);
  for(let j=0;j<i;j++){
   const [other,q]=entries[j];
   between=Math.min(between,Math.hypot(p[0]-q[0],p[1]-q[1])-r-radius(other));
  }
 }
 const screenGap=Math.min(...entries.map(([id,p])=>
  L.screen.center[1]-L.screen.size[1]/2-p[1]-radius(id)));
 return {dialToDialMm:between,dialToEdgeMm:edge,dialToScreenMm:screenGap,
  reservoirGapMm:L.hot[0]-L.hotSize[0]/2-L.cold[0]-G.thermal.coldOuterHalfWidth};
}
