export const H = Object.freeze({
 counter:{center:[785,20,70],size:[470,380,132],face:138},
 screen:{center:[785,100,140.2],size:[410,170]},
 base:{center:[323,72,24],size:[350,258,40]},
 window:[323,65,190],windowRadius:10,sourceOffset:35,
 sourceRadius:8,activeRadius:.5,activeHeight:4.2,
 rotorRadius:12,rotorHoleRadius:4,rotorEccentricity:6,
 guideRadius:2,collarInnerRadius:2.2,
 pivotOuterRadius:2,pivotBoreRadius:1.25,pivotPinRadius:1,
 drive:{center:[323,-217,10],size:[440,94,16]},
 scope:{center:[1185,20,65],size:[300,380,122],face:128},
 scopeScreen:{center:[1185,95,130.2],size:[270,180]},
 controls:{
  gate:[616,-39,148],monitor:[759,-39,148],start:[922,-39,145.5],
  input:[616,-124,145.5],voltage:[759,-124,148],
  reset:[850,-124,145.5],power:[928,-124,145.5],
  distanceA:[140,-211,28],shutterA:[213,-211,28],aimA:[286,-211,28],
  aimB:[360,-211,28],shutterB:[433,-211,28],distanceB:[506,-211,28],
  scopeSpan:[1107,-39,138],scopeGain:[1185,-39,138],scopeTrigger:[1263,-39,138],
  scopeCursor:[1107,-124,138],scopeClear:[1185,-124,135.5],scopeCapture:[1263,-124,135.5]
 }
});
export const COUPLED_FRONT={horizontal:8,vertical:51,zoom:.9,target:[740,0,110]};
const pose=(target,zoom,vertical=76,horizontal=0)=>({target:[...target],zoom,vertical,horizontal});
export const coupledMeterView=()=>pose(H.screen.center,2.75);
export const coupledControlsView=()=>pose([785,-78,143],3.1);
export const coupledDetectorView=()=>pose([323,65,147],2.8,18,12);
export const coupledDriveView=()=>pose([323,-213,24],3.1);
export const coupledScopeView=()=>pose(H.scopeScreen.center,3.4);

export function carriageClearance(state) {
 const zA=H.window[2]-state.distanceAmm,zB=H.window[2]-state.distanceBmm;
 const envelope=Math.hypot(18,9);
 return {
  collarToGuide:H.collarInnerRadius-H.guideRadius,
  rotorToLowerCover:.5,rotorToUpperCover:.5,
  sourceToWindow:Math.min(state.distanceAmm,state.distanceBmm)-envelope,
  sourceToFloor:Math.min(zA,zB)-envelope-46,
  betweenCarriages:2*H.sourceOffset-2*envelope,
  guideToRotor:18-H.rotorRadius-H.guideRadius,
  pivotToCollar:18-10-3.6,
  pivotBoreToPin:H.pivotBoreRadius-H.pivotPinRadius,
  pivotToSource:2.4-H.pivotOuterRadius,
  frameToFloor:Math.min(zA,zB)-23.5-46,
  rotorToFrame:12.5-H.rotorRadius
 };
}
export function coupledClearance(state) {
 const items=Object.entries(H.controls);
 let between=Infinity,edge=Infinity;
 const radius=id=>['start','input','reset','power','scopeCapture','scopeClear'].includes(id)?12:22.6;
 for(let i=0;i<items.length;i++) {
  const [id,[x,y]]=items[i],r=radius(id),body=id.startsWith('scope')?H.scope:i<7?H.counter:H.drive;
  edge=Math.min(edge,body.size[0]/2-Math.abs(x-body.center[0])-r,
   body.size[1]/2-Math.abs(y-body.center[1])-r);
  for(let j=0;j<i;j++) {
   const [other,[u,v]]=items[j];
   between=Math.min(between,Math.hypot(x-u,y-v)-r-radius(other));
  }
 }
 const carriage=carriageClearance(state);
 return {knobToBezel:1.5,latchedCapToBezel:.5,betweenControls:between,betweenInstruments:15,
  panelEdge:edge,carriage,minimum:Math.min(1.5,.5,between,edge,...Object.values(carriage))};
}
