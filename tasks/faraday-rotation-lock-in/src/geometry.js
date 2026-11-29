// Mechanical dimensions: mm, optical axis +X, faceplates in XY, Z up.
const freeze=o=>{
 if(o&&typeof o==='object'){Object.values(o).forEach(freeze);Object.freeze(o);}return o;
};
export const G=freeze({
 wavelengthNm:532,
 current:{min:0,max:5,perTurn:.5,resolution:.001,tau:.22},
 analyzer:{min:0,max:180,perTurn:10,resolution:.01,rotorRadius:37,statorInner:38.5,outerRadius:47},
 meter:{powerResolution:.001,fieldResolutionMT:.01,tau:.12,fullScaleUW:2000},
 tolerance:{relative:.025,absolute:.6},
 knob:{radius:23,height:7,centerAboveFace:10,mountTopAboveFace:5},
 button:{radius:9,height:5,mountRadius:12},
 glassRadius:6,boreRadius:14,
 // Effective thin-solenoid calibration; samples are centered on its axis.
 coils:{
  bench:{length:240,radius:35,turns:2400,sampleLength:120,outerRadius:44},
  module:{length:180,radius:30,turns:2000,sampleLength:100,outerRadius:40}
 },
 layouts:{
  bench:{
   base:{size:[1080,570,26],center:[600,5,-13]},
   rail:{size:[890,68,28],center:[605,135,28]},
   axis:[600,135,150],
   sourceX:245,polarizerX:350,analyzerX:850,detectorX:985,
   sourceBox:{size:[280,220,86],center:[345,-100,49]},
   readerBox:{size:[400,220,86],center:[815,-100,49]},
   faceZ:94,
   fieldScreen:[345,-51,100.2],powerScreen:[909,-51,100.2],angleScreen:[720,-51,100.2],
   controls:{current:[290,-155,104],power:[393,-148,101.5],reverse:[451,-148,101.5],analyzer:[813,-157,104]},
   plate:{size:[256,55],center:[602,64,43.3]},tubeKind:'open-winding'
  },
  module:{
   base:{size:[940,560,26],center:[600,5,-13]},
   housing:{size:[750,432,92],center:[600,-5,52]},
   rail:{size:[646,61,16],center:[600,113,108]},
   axis:[600,113,182],
   sourceX:322,polarizerX:398,analyzerX:803,detectorX:885,
   faceZ:100,
   fieldScreen:[397,-65,106.2],powerScreen:[868,-65,106.2],angleScreen:[680,-65,106.2],
   controls:{current:[339,-169,110],power:[441,-160,107.5],reverse:[498,-160,107.5],analyzer:[775,-169,110]},
   plate:{size:[234,49],center:[596,31,101.3]},tubeKind:'shielded-cartridge'
  }
 }
});
export const FRONT=freeze({horizontal:10,vertical:49,zoom:1.04,target:[600,0,95]});
export const layoutFor=state=>G.layouts[state.variant];
export const coilFor=state=>G.coils[state.variant];

// Full moving envelopes. Shafts/fasteners are intentional joined surfaces.
export function clearances(variant){
 const L=G.layouts[variant],C=G.coils[variant],ids=['current','analyzer'];
 const envelope=G.knob.radius+1; // includes all knurling corners at every turn
 const face=ids.map(id=>L.controls[id][2]-G.knob.height/2-(L.faceZ+G.knob.mountTopAboveFace));
 const a=L.controls.current,b=L.controls.analyzer;
 const knobSeparation=Math.hypot(a[0]-b[0],a[1]-b[1])-2*envelope;
 const buttonGaps=ids.flatMap(id=>['power','reverse'].map(button=>{
  const k=L.controls[id],p=L.controls[button];
  return Math.hypot(k[0]-p[0],k[1]-p[1])-envelope-G.button.mountRadius;
 }));
 const edges=ids.flatMap(id=>{
  const k=L.controls[id],owner=L.housing??(id==='current'?L.sourceBox:L.readerBox);
  return [0,1].map(axis=>owner.size[axis]/2-Math.abs(k[axis]-owner.center[axis])-envelope);
 });
 const railTop=L.rail.center[2]+L.rail.size[2]/2;
 return {
  knobMount:Math.min(...face),knobSeparation,knobToButton:Math.min(...buttonGaps),knobToEdge:Math.min(...edges),
  analyzerBearing:G.analyzer.statorInner-G.analyzer.rotorRadius,
  sampleBore:G.boreRadius-G.glassRadius,
  analyzerRail:L.axis[2]-G.analyzer.outerRadius-railTop,
  windingRail:L.axis[2]-C.outerRadius-railTop,
  sampleAxial:(C.length-C.sampleLength)/2,
  sourcePolarizer:L.polarizerX-L.sourceX-54-7,
  polarizerCoil:L.axis[0]-C.length/2-7.5-L.polarizerX-7,
  coilAnalyzer:L.analyzerX-7.5-(L.axis[0]+C.length/2+7.5),
  analyzerDetector:L.detectorX-24.5-L.analyzerX-7.5
 };
}

// Dimensions of the reused hardware() primitives, also checked against their
// actual vertex buffers. Positive signed overlap means penetration, not gap.
export const MECHANICS=freeze({
 releaseMM:.002,buttonTravel:.7,knobTop:4.7,knurlRadialHalf:.55,knurlTangentHalf:.6,
 knobMount:{inner:18,outer:27,height:2,aboveFace:4},
 buttonMount:{radius:12,height:3,aboveFace:2.5},
 rotorMinX:-5.3,rotorMaxX:4,statorLength:12
});
export function mechanicalSweeps(variant){
 const L=G.layouts[variant],M=MECHANICS;
 const knobRadius=Math.hypot(G.knob.radius+M.knurlRadialHalf,M.knurlTangentHalf);
 const result=['current','analyzer'].map(id=>({
  id,axis:2,origin:[...L.controls[id]],radius:knobRadius,
  lo:-G.knob.height/2,hi:M.knobTop,offset:[0,0],
  command:id==='current'?[0,5]:[0,180],unit:id==='current'?'A':'deg',
  revolutions:id==='current'?[0,10]:[0,18]
 }));
 for(const id of ['power','reverse'])result.push({
  id,axis:2,origin:[...L.controls[id]],radius:G.button.radius,
  lo:-G.button.height/2,hi:G.button.height/2,offset:[-M.buttonTravel,0],
  command:[0,M.buttonTravel],unit:'mm stroke'
 });
 result.push({id:'rotor',axis:0,origin:[L.analyzerX,L.axis[1],L.axis[2]],
  radius:G.analyzer.rotorRadius,lo:M.rotorMinX,hi:M.rotorMaxX,offset:[0,0],
  command:[0,180],unit:'deg',revolutions:[0,.5]});
 return result;
}
export function sweepBox(s){
 const min=s.origin.map(x=>x-s.radius),max=s.origin.map(x=>x+s.radius);
 min[s.axis]=s.origin[s.axis]+s.lo+s.offset[0];
 max[s.axis]=s.origin[s.axis]+s.hi+s.offset[1];
 return {min,max};
}
export function signedBoxOverlap(a,b){
 return Math.min(...[0,1,2].flatMap(k=>[a.max[k]-b.min[k],b.max[k]-a.min[k]]));
}
function clipAxial(poly,axis,limit,sign){
 const out=[];
 for(let j=0;j<poly.length;j++){
  const p=poly[j],q=poly[(j+1)%poly.length];
  const dp=sign*(p[axis]-limit),dq=sign*(q[axis]-limit);
  if(dp>=0)out.push(p);
  if((dp>=0)!==(dq>=0)){
   const t=dp/(dp-dq);out.push(p.map((v,k)=>v+t*(q[k]-v)));
  }
 }
 return out;
}
function projectedDistance(poly,axis){
 const axes=[0,1,2].filter(k=>k!==axis);
 const points=poly.map(p=>[p[axes[0]],p[axes[1]]]);
 let min2=Infinity,positive=false,negative=false,area=0;
 for(let j=0;j<points.length;j++){
  const p=points[j],q=points[(j+1)%points.length];
  const dx=q[0]-p[0],dy=q[1]-p[1],cross=p[0]*q[1]-p[1]*q[0];
  area+=cross;positive||=cross>1e-12;negative||=cross< -1e-12;
  const d=dx*dx+dy*dy,t=d?Math.max(0,Math.min(1,-(p[0]*dx+p[1]*dy)/d)):0;
  min2=Math.min(min2,(p[0]+t*dx)**2+(p[1]+t*dy)**2);
 }
 if(Math.abs(area)>1e-12&&!(positive&&negative))return 0;
 return Math.sqrt(min2);
}
// Continuous rotary/linear swept cylinder against one actual mesh triangle.
// Axial clipping avoids replacing curved wires or annuli by solid AABBs.
// This is a conservative signed bound: a positive bound can only be released
// after it is below the physical tolerance, never by labelling it a contact.
export function signedTriangleSweep(s,triangle){
 const lo=s.lo+s.offset[0],hi=s.hi+s.offset[1],axis=s.axis;
 const p=triangle.map(v=>v.map((x,k)=>x-s.origin[k]));
 const a=p.map(v=>v[axis]);
 const axial=Math.min(hi-Math.min(...a),Math.max(...a)-lo);
 if(axial<0)return axial;
 const clipped=clipAxial(clipAxial(p,axis,lo,1),axis,hi,-1);
 if(!clipped.length)return Math.min(0,axial);
 return Math.min(axial,s.radius-projectedDistance(clipped,axis));
}
export function signedSweeps(a,b){
 const broad=signedBoxOverlap(sweepBox(a),sweepBox(b));
 if(broad<0||a.axis!==b.axis)return broad;
 const axes=[0,1,2].filter(k=>k!==a.axis);
 const radial=a.radius+b.radius-Math.hypot(...axes.map(k=>a.origin[k]-b.origin[k]));
 const aa=sweepBox(a),bb=sweepBox(b),k=a.axis;
 return Math.min(radial,aa.max[k]-bb.min[k],bb.max[k]-aa.min[k]);
}
