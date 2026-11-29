import {G as LEGACY,onFace} from './geometry.js';
export {onFace};
// All mechanical dimensions in mm. Electrical stops are the real control travel.
export const C=Object.freeze({
 amplitude:{min:0,max:420,pitch:40,quantum:.1},
 frequency:{min:1,max:50,pitch:5,quantum:.1},
 trimX:{min:-.5,max:.5,pitch:.1,quantum:.001},
 trimI:{min:-.5,max:.5,pitch:.1,quantum:.001},
 leakage:{min:0,max:400,pitch:20,quantum:.1},
 qZero:{min:-20,max:20,pitch:2,quantum:.001},
 cursor:{min:0,max:1024,pitch:128,quantum:1},
 xScales:[.5,1,2],iScales:[.05,.1,.2,.5,1,2,5],qScales:[.5,1,2,5,10],
 intervals:1024,divider:100,transimpedanceOhm:2000,
 adcQuantumV:.001,adcLimitV:10,chargeQuantumUC:.001,dcGateS:.01,
 referenceHz:LEGACY.referenceHz,referenceAmplitudeV:LEGACY.referenceAmplitudeV,
 tolerance:LEGACY.tolerance,
});
const tilt=55;
export const L={
 source:{anchor:[225,105,196],tilt,size:[224,310,88]},
 scope:{anchor:[726,107,235],tilt,size:[586,402,110]},
 display:{center:[-63,44,3],size:[406,254]},
 sourceDisplay:{center:[0,77,3],size:[184,89]},
 controls:{
  amplitude:{face:'source',p:[-50,-23,10]},frequency:{face:'source',p:[50,-23,10]},
  power:{face:'source',p:[-62,-111,6]},mode:{face:'source',p:[0,-111,6]},
  ground:{face:'scope',p:[191,153,6]},hold:{face:'scope',p:[256,153,6]},
  cursor:{face:'scope',p:[222,73,10]},page:{face:'scope',p:[222,-9,6]},
  trimX:{face:'scope',p:[-238,-129,9]},trimI:{face:'scope',p:[-171,-129,9]},
  leakage:{face:'scope',p:[-82,-129,10]},qZero:{face:'scope',p:[15,-129,10]},
  xScale:{face:'scope',p:[112,-128,6]},yScale:{face:'scope',p:[177,-128,6]},
  close:{face:'scope',p:[247,-128,6]},
 },
 fixture:{center:[553,-208,28],size:[386,132,22]},
};
export const CURRENT_FRONT={horizontal:7,vertical:36,zoom:1.02,target:[555,0,151]};
export const currentScopeView=()=>({horizontal:0,vertical:35,zoom:1.95,target:onFace(L.scope,[-9,15,6])});
export const currentScreenView=()=>({horizontal:0,vertical:35,zoom:2.6,target:onFace(L.scope,[-60,42,6])});
export const currentSourceView=()=>({horizontal:0,vertical:35,zoom:3.25,target:onFace(L.source,[0,25,6])});
export const currentSpecimenView=()=>({horizontal:0,vertical:69,zoom:4.25,target:[548,-205,55]});
