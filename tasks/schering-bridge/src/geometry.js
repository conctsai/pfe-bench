// Dimensions in mm; faceplates are in XY and Z is up.
const freeze = o => {
 if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); }
 return o;
};
export const G = freeze({
 frequencyHz:1000, sourceVrms:5, sourceOhm:50,
 standardNF:10, fixedOhm:1000,
 checkNF:8, checkTanDelta:.006,
 detectorOhm:1e6, detectorPF:60, detectorTauS:.16,levelQuantumDB:.1,
 r3:{min:250,max:1600,pitch:100,quantum:.1},
 c4:{min:0,max:12,pitch:1,quantum:.001},
 ranges:{
  coarse:{fullScaleMV:1999.99,quantumMV:.01,digits:2},
  fine:{fullScaleMV:25,quantumMV:.001,digits:3}
 },
 nullMV:.060,
 tolerance:{capacitanceRelative:.006,capacitanceNF:.05,tanRelative:.025,tanAbsolute:.0005},
 knob:{radius:28,centerAboveFace:10,mountTop:5,envelopeRadius:28.85},
 layouts:{
  bench:{
   housing:{center:[450,30,63],size:[610,360,114],faceZ:122},
   detector:[450,117,122],detectorSize:[220,80],
   r3:[292,-20,122],c4:[608,-20,122],
   r3Display:[292,51,122],c4Display:[608,51,122],
   power:[423,-48,122],range:[478,-48,122],input:[628,132,122],transfer:[248,132,122],guard:[195,-36,122],
   inputPath:[450,177,122],inputPathSize:[490,22],
   fixture:{center:[900,30,27],size:[240,310,42],faceZ:50},
   unknown:[900,80,50],standard:[900,-26,50],check:[900,-93,50],
   legend:[450,-119,122],
   divider:null
  },
  module:{
   housing:{center:[580,25,65],size:[710,450,118],faceZ:126},
   detector:[444,142,126],detectorSize:[298,76],
   r3:[345,-28,126],c4:[551,-28,126],
   r3Display:[345,49,126],c4Display:[551,49,126],
   power:[338,-174,126],range:[550,-174,126],input:[444,-174,126],transfer:[872,202,126],guard:[772,204,126],
   inputPath:[447,229,126],inputPathSize:[350,24],
   fixture:{center:[789,23,141],size:[202,282,18],faceZ:152},
   unknown:[789,83,152],standard:[789,-23,152],check:[789,-95,152],
   legend:[447,-134,126],
   divider:666
  }
 },
 table:{center:[580,20,-15],size:[1090,650,30]}
});
export const FRONT = freeze({horizontal:8,vertical:56,zoom:1.2,target:[580,25,68]});
export const layout = state => G.layouts[state.variant];
// Swept circular envelopes are conservative for every multi-turn shaft angle.
export function controlClearance(variant) {
 const L=G.layouts[variant],k=G.knob;
 const pair=Math.hypot(L.r3[0]-L.c4[0],L.r3[1]-L.c4[1])-2*k.envelopeRadius;
 const edges=['r3','c4'].map(id=>{
  const p=L[id],b=L.housing;
  return Math.min(b.size[0]/2-Math.abs(p[0]-b.center[0]),
   b.size[1]/2-Math.abs(p[1]-b.center[1]))-k.envelopeRadius;
 });
 const p=L.input,bezel=11,b=L.housing;
 const inputKnob=Math.min(...['r3','c4'].map(id=>Math.hypot(p[0]-L[id][0],p[1]-L[id][1])-bezel-k.envelopeRadius));
 const inputButtons=Math.min(...['power','range'].map(id=>Math.hypot(p[0]-L[id][0],p[1]-L[id][1])-2*bezel));
 const inputEdge=Math.min(b.size[0]/2-Math.abs(p[0]-b.center[0]),b.size[1]/2-Math.abs(p[1]-b.center[1]))-bezel;
 const plateGap=(at,size)=>Math.hypot(Math.max(0,Math.abs(p[0]-at[0])-size[0]/2),
  Math.max(0,Math.abs(p[1]-at[1])-size[1]/2))-bezel;
 return {mount:k.centerAboveFace-3.5-k.mountTop,pair,edge:Math.min(...edges),
  inputKnob,inputButtons,inputEdge,
  inputDetector:plateGap(L.detector,L.detectorSize.map(v=>v+7)),
  inputPath:plateGap(L.inputPath,L.inputPathSize),
  inputLegend:plateGap(L.legend,[variant==='bench'?520:348,47]),
  transferKnob:Math.min(...['r3','c4'].map(id=>Math.hypot(L.transfer[0]-L[id][0],L.transfer[1]-L[id][1])-bezel-k.envelopeRadius)),
  transferButtons:Math.min(...['power','range','input'].map(id=>Math.hypot(L.transfer[0]-L[id][0],L.transfer[1]-L[id][1])-2*bezel)),
  transferEdge:Math.min(b.size[0]/2-Math.abs(L.transfer[0]-b.center[0]),b.size[1]/2-Math.abs(L.transfer[1]-b.center[1]))-bezel,
  transferDetector:Math.hypot(Math.max(0,Math.abs(L.transfer[0]-L.detector[0])-(L.detectorSize[0]+7)/2),Math.max(0,Math.abs(L.transfer[1]-L.detector[1])-(L.detectorSize[1]+7)/2))-bezel,
  guardKnob:Math.min(...['r3','c4'].map(id=>Math.hypot(L.guard[0]-L[id][0],L.guard[1]-L[id][1])-bezel-k.envelopeRadius)),
  guardButtons:Math.min(...['power','range','input','transfer'].map(id=>Math.hypot(L.guard[0]-L[id][0],L.guard[1]-L[id][1])-2*bezel)),
  guardEdge:Math.min(b.size[0]/2-Math.abs(L.guard[0]-b.center[0]),b.size[1]/2-Math.abs(L.guard[1]-b.center[1]))-bezel};
}
