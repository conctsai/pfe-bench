// Native electrical scales and mechanical dimensions (mm). Face coordinates
// are local XY; their exposed normal is tilted toward the observer.
export const G = Object.freeze({
 amplitude:{min:0,max:420,pitch:40,quantum:.1},
 frequency:{min:1,max:50,pitch:5,quantum:.1},
 trimX:{min:-.5,max:.5,pitch:.1},
 trimY:{min:-1,max:1,pitch:.2},
 cursor:{min:0,max:512,pitch:64},
 xScales:[.5,1,2], yScales:[.5,1,2,5],
 adcQuantumV:.001, adcLimitV:12,
 divider:100, intervals:512,
 referenceHz:5, referenceAmplitudeV:420,
 tolerance:{PrAbsolute:.6,PrRelative:.035,EcAbsolute:.12,EcRelative:.045},
 benchSize:[1120,650,24], benchCenter:[555,0,-12],
});
const tilt=55;
export const LAYOUTS = {
 bench:{
  source:{anchor:[255,100,183],tilt,size:[220,285,85]},
  scope:{anchor:[710,100,214],tilt,size:[500,350,105]},
  display:{center:[-60,25,3],size:[330,242]},
  sourceDisplay:{center:[0,65,3],size:[174,73]},
  controls:{
   amplitude:{face:'source',p:[-50,-34,9]},frequency:{face:'source',p:[50,-34,9]},
   power:{face:'source',p:[-60,-112,6]},
   ground:{face:'scope',p:[146,110,6]},hold:{face:'scope',p:[209,110,6]},
   cursor:{face:'scope',p:[180,25,10]},
   trimX:{face:'scope',p:[149,-61,8]},trimY:{face:'scope',p:[208,-61,8]},
   xScale:{face:'scope',p:[145,-130,6]},yScale:{face:'scope',p:[209,-130,6]},
   calibration:{face:'conditioner',p:[112,-259,54]},
   calibrationAxis:{face:'conditioner',p:[285,-259,54]},
  },
  fixture:{center:[550,-205,30],size:[384,132,22]},
 },
 module:{
  source:{anchor:[560,115,215],tilt,size:[640,355,100]},
  scope:{anchor:[560,115,215],tilt,size:[640,355,100]},
  display:{center:[-100,31,3],size:[370,244]},
  sourceDisplay:{center:[202,102,3],size:[164,68]},
  controls:{
   amplitude:{face:'source',p:[158,22,9]},frequency:{face:'source',p:[248,22,9]},
   power:{face:'source',p:[264,-80,6]},
   ground:{face:'scope',p:[133,-80,6]},hold:{face:'scope',p:[199,-80,6]},
   cursor:{face:'scope',p:[-242,-131,10]},
   trimX:{face:'scope',p:[-143,-128,8]},trimY:{face:'scope',p:[-86,-128,8]},
   xScale:{face:'scope',p:[-4,-130,6]},yScale:{face:'scope',p:[60,-130,6]},
   calibration:{face:'conditioner',p:[112,-259,54]},
   calibrationAxis:{face:'conditioner',p:[285,-259,54]},
  },
  fixture:{center:[585,-205,30],size:[340,132,22]},
 },
};
export function onFace(face,p) {
 const a=face.tilt*Math.PI/180, [x,y,z]=p;
 return [face.anchor[0]+x,face.anchor[1]+y*Math.cos(a)-z*Math.sin(a),face.anchor[2]+y*Math.sin(a)+z*Math.cos(a)];
}
export const FRONT={horizontal:8,vertical:36,zoom:1.08,target:[555,0,143]};
export function scopeView(state) {
 const L=LAYOUTS[state.variant];
 // Include cursor/zero controls below the screen, not just cropped digits.
 const x=L.display.center[0]+(state.variant==='bench'?40:10);
 return {horizontal:0,vertical:35,zoom:2.2,target:onFace(L.scope,[x,0,6])};
}
export function sourceView(state) {
 const L=LAYOUTS[state.variant];
 const mod=state.variant==='module';
 return {horizontal:0,vertical:35,zoom:mod?3.6:3.4,target:onFace(L.source,[L.sourceDisplay.center[0],mod?55:20,6])};
}
export function specimenView(state) {
 const p=LAYOUTS[state.variant].fixture.center;
 return {horizontal:0,vertical:69,zoom:4.5,target:[p[0]-24,p[1],p[2]+22]};
}
export function recorderPlateView() {
 return {horizontal:0,vertical:69,zoom:4.0,target:[213,-209,54]};
}
