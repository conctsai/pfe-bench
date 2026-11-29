// Pulse transit bench. All mechanical coordinates are native millimetres.
const freeze=o=>{if(o&&typeof o==='object'){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
export const T=freeze({
 design:'acoustic-transit', toleranceRelative:.015, mechanicalGateMm:.002,
 wavelengthNm:632.8,index:2.26,frequencyMHz:80,
 cell:{lengthMm:50,depthMm:12,heightMm:14,origin:[575,10,0],yawRad:-.0065,beamZ:140},
 optical:{inputMw:1,beamSigmaMm:.45,focusSigmaMm:.04,halfOrders:3,
  amplitudeLossPerMm:.004,lensDistanceMm:110,focalMm:100,lensRadiusMm:18,
  apertureMm:[.8,1.85]},
 pulse:{periodUs:200,rfTauUs:.020,piezoTauUs:.060},
 detector:{tauUs:.080,gainVperMw:1.5,fullScaleV:1.2,bits:12},
 scope:{sampleUs:.010,minUs:-3,maxUs:27,voltsPerDiv:.25},
 amplitude:{min:0,max:1,pitch:.1,resolution:.01},
 width:{min:.5,max:4,pitch:.25,resolution:.01},
 beam:{min:2,max:48,pitch:2.5,resolution:.01},
 timebase:{min:.5,max:3,pitch:.25,resolution:.25},
 cursorA:{min:-2,max:26,pitch:2,resolution:.01},
 cursorB:{min:-2,max:26,pitch:2,resolution:.01},
 drive:{rateMmS:8,tauS:.10},
 base:{size:[1210,960,28],center:[630,75,-14]},
 source:{size:[280,424,72],center:[243,-100,42]},
 controller:{size:[430,248,72],center:[947,-207,42]},
 receiver:{size:[460,438,80],center:[947,210,46]},
 sourceFace:{size:[242,106],center:[243,30,80]},
 positionFace:{size:[370,84],center:[947,-145,80]},
 scopeFace:{size:[414,222],center:[947,292,88]},
 controls:{amplitude:[180,-91,85],width:[306,-91,85],
  laser:[167,-227,84],run:[243,-227,84],pulse:[319,-227,84],
  beam:[947,-257,85],cursorA:[812,70,93],cursorB:[947,70,93],timebase:[1082,70,93]},
 knob:{radius:20,height:7,topZ:4.7,ridgeHalfRadial:.55,ridgeHalfTangential:.6,
  mount:{inner:21,outer:24,height:2,z:-6}},
 button:{radius:9,height:5,travelMm:.6,returnTauS:.08,
  mount:{inner:9.2,outer:11,height:3,z:-2.8}},
 guide:{ys:[-205,225],z:30,radius:6,length:100,centerX:25,
  bore:6.2,bearingRadius:9,bearingLength:28,stopGapMm:.010,stopLength:4},
 ruler:{size:[60,14,1.5],center:[25,-24,134]},
 calibration:{size:[275,134],center:[260,267,3]},
});
export const TRANSIT_FRONT=freeze({horizontal:7,vertical:56,zoom:.74,target:[636,62,60]});
const pose=(target,zoom,vertical=79,horizontal=0)=>({target,zoom,vertical,horizontal});
export const transitViews={
 overview:()=>structuredClone(TRANSIT_FRONT),
 source:()=>pose([243,-100,82],2.05),
 position:()=>pose([947,-205,84],2.5),
 scope:()=>pose([...T.scopeFace.center],2.55,83),
 cursors:()=>pose([947,72,93],2.65),
 calibration:()=>pose([...T.calibration.center],3.5),
 crystal:()=>pose([600,-1,139],7,48,12),
 stage:()=>pose([600,-188,39],6,63,15),
 optics:()=>pose([600,15,145],1.7,68,7),
 detector:()=>pose([600,226,147],7,43,12),
 button:()=>pose([...T.controls.pulse],8,38,20),
};
export function slewBeam(actual,target,seconds){
 const d=target-actual,s=Math.abs(d),{rateMmS:v,tauS:tau}=T.drive;
 const ramp=Math.max(0,(s-v*tau)/v);
 const left=seconds<=ramp?s-v*seconds:Math.min(s,v*tau)*Math.exp(-(seconds-ramp)/tau);
 return left<1e-11?target:target-Math.sign(d)*left;
}
export function cellToWorld([x,y,z]){
 const a=T.cell.yawRad,[ox,oy,oz]=T.cell.origin;
 return [ox+x*Math.cos(a)-y*Math.sin(a),oy+x*Math.sin(a)+y*Math.cos(a),oz+z];
}
// In the cell frame the incident ray is (sin(phi),cos(phi)). In the
// laboratory it is exactly +Y. Beam position refers to the crystal midplane.
export function collectorCenter(){
 const {depthMm:d,yawRad:phi}=T.cell,beta=Math.asin(Math.sin(phi)/T.index);
 const l=T.optical.lensDistanceMm;
 return [d/2*Math.tan(beta)+l*Math.sin(phi),d/2+l*Math.cos(phi),T.cell.beamZ];
}
