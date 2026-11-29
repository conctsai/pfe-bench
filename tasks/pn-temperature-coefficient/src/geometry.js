import {COMPENSATOR} from './null-meter.js';
// Mechanical dimensions in mm; Z up. All control faces lie in XY.
const freeze = o => {
 if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); }
 return o;
};
// Fixed external bypass fixture, independent of the diode/target RNG.
const bypass={r25Ohm:2200,betaK:3950,dissipationWK:.004,tauS:1.5,calibrationV:.600};
function calibrationOhm(bathC) {
 let beadC=bathC;
 const R=C=>bypass.r25Ohm*Math.exp(bypass.betaK*(1/(C+273.15)-1/298.15));
 for(let n=0;n<24;n++)beadC=bathC+bypass.calibrationV**2/(R(beadC)*bypass.dissipationWK);
 return Math.round(R(beadC)); // integer-ohm values actually printed on the plaque
}
// One mechanical specification is used by construction, sweep proofs and mesh checks.
export const M = freeze({
 releaseMM:.002,
 knob:{radius:19,gap:1.5,bodyHeight:7,top:4.7,
  ridgeRadial:1.1,ridgeTangential:1.2,ridgeHeight:6,ridges:36,
  collarInner:19.3,collarOuter:22,collarHeight:1.3},
 button:{radius:8,height:5,travel:1,bezelInner:8.3,bezelOuter:11,
  bezelHeight:2,bezelBelowCenter:3.8},
 stirrer:{radius:2,length:20,aboveWell:4,angularSpeed:2.4},
 probe:{radius:3,offset:14,tipAboveWell:7},
 bypass:{radius:1.4,length:6,height:18,offsetY:-22,pinOffset:8,leadRadius:.25,pinAboveRim:25},
 rtdCoil:{offsetX:18,offsetY:18,radius:5.7,turns:8,bottom:8.4,rise:11.2,
  wireRadius:.3,formerInner:5,formerOuter:5.4,formerBottom:8,formerHeight:12,
  inputOffset:1.6,inputOffsetY:9,outputOffsetY:7.3,aboveRim:25},
 vessel:{floor:2,wall:5,rimInnerInset:1,rimOuterExtra:8,rimHeight:3}
});
export const G = freeze({
 task:'pn-temperature-coefficient',
 referenceK:298.15, markedC:40, markedMA:1,
 temperature:{min:20,max:70,pitch:5,quantum:.1},
 current:{min:.1,max:3,pitch:.5,quantum:.001},
 reference:COMPENSATOR.reference,sensitivity:COMPENSATOR.sensitivity,input:COMPENSATOR.input,
 ratioCalibrationScreen:{center:[570,-151,3.1],size:[620,50]},
 ratioCalibrationBox:{center:[570,-151,1.5],size:[640,54,3]},
 resolution:{temperatureC:.01,currentMA:.001,voltageMV:.01},
 toleranceMVK:.035,
 complianceV:2, sourceTauS:.3, meterTauS:.6,
 bypass:{...bypass,calibration:{r35Ohm:calibrationOhm(35),r40Ohm:calibrationOhm(40),r45Ohm:calibrationOhm(45)}},
 calibrationScreen:{center:[160,-200,3.1],size:[158,114]},
 calibrationBox:{center:[160,-191,1.5],size:[170,146,3]},
 rtdCalibrationScreen:{center:[980,-200,3.1],size:[158,114]},
 rtdCalibrationBox:{center:[980,-191,1.5],size:[170,146,3]},
 knobRadius:M.knob.radius, knobGap:M.knob.gap, buttonRadius:M.button.radius,
 bench:{size:[1010,570,24],center:[570,15,-12]},
 layouts:{
  bench:{
   source:{size:[220,290,92],center:[260,30,52]},
   bath:{size:[280,330,118],center:[570,45,65]},
   meter:{size:[250,290,104],center:[860,30,58]},
   well:{center:[570,118,127],radius:52,depth:48}, // vessel bottom rests on faceplate
   sourceScreen:{center:[260,74,101],size:[180,85]},
   thermalScreen:{center:[570,-5,127],size:[222,51]},
   meterScreen:{center:[860,65,113],size:[214,100]},
   controls:{current:[274,-57,106],temperature:[585,-76,132],power:[190,-62,106],
    reference:[790,-60,118],input:[860,-60,118],sensitivity:[930,-60,118]},
   thermal:{tau:45,maxRate:.18,volumeML:240,heaterW:200},
  },
  module:{
   // Rear table strip, clear of the housing's y=220 mm back edge and
   // the bench stop at y=288 mm. No cantilever or control overlap.
   ratioCalibrationScreen:{center:[570,257,3.1],size:[620,50]},
   ratioCalibrationBox:{center:[570,257,1.5],size:[640,54,3]},
   housing:{size:[650,380,112],center:[570,30,62]},
   well:{center:[412,116,121],radius:34,depth:34},
   sourceScreen:null,
   thermalScreen:{center:[420,-15,121],size:[218,52]},
   meterScreen:{center:[730,60,121],size:[238,142]},
   controls:{current:[708,-88,126],temperature:[430,-104,126],power:[639,-104,126],
    reference:[780,-88,126],sensitivity:[852,-88,126],input:[638,-48,126]},
   thermal:{tau:30,maxRate:.28,volumeML:80,heaterW:110},
  }
 }
});
export const FRONT = freeze({horizontal:10,vertical:57,zoom:1.06,target:[570,15,75]});
export const layoutFor = state => G.layouts[state.variant];

// Real rim/shaft clearance, not an enlarged click volume.
export function controlClearance(variant) {
 const L=G.layouts[variant],r=M.knob.collarOuter;
 const radius=id=>id==='power'?M.button.bezelOuter:r;
 const face=id=>variant==='module'?L.housing:id==='temperature'?L.bath:
  ['reference','sensitivity','input'].includes(id)?L.meter:L.source;
 const entries=Object.entries(L.controls);
 let minimum=Infinity;
 for(const [id,p] of entries) {
  const H=face(id);
  for(let axis=0;axis<2;axis++)minimum=Math.min(minimum,H.size[axis]/2-Math.abs(p[axis]-H.center[axis])-radius(id));
  for(const [other,q] of entries)if(other!==id)
   minimum=Math.min(minimum,Math.hypot(p[0]-q[0],p[1]-q[1])-radius(id)-radius(other));
 }
 return {edgeAndControlMM:minimum,shaftToFaceMM:G.knobGap,
  shaftToCollarMM:Number((M.knob.gap-M.knob.collarHeight).toFixed(3))};
}

export function liquidDepth(variant) {
 const L=G.layouts[variant],area=Math.PI*L.well.radius**2;
 // Two radius-3 mm sheaths start 5 mm above the vessel floor.
 // A fully submerged cylindrical stir bar is radius 2 mm, length 20 mm.
 const probes=2*Math.PI*M.probe.radius**2,bar=Math.PI*M.stirrer.radius**2*M.stirrer.length;
 const tipClearance=M.probe.tipAboveWell-M.vessel.floor,N=M.bypass;
 const pins=2*Math.PI*N.leadRadius**2;
 const bead=Math.PI*N.radius**2*N.length+pins*(N.pinOffset-N.length/2);
 const pinClearance=N.height-M.vessel.floor;
 const C=M.rtdCoil,wireArea=Math.PI*C.wireRadius**2,stemArea=4*wireArea;
 const helixLength=Math.hypot(2*Math.PI*C.radius*C.turns,C.rise);
 const formers=2*Math.PI*(C.formerOuter**2-C.formerInner**2)*C.formerHeight;
 const inputLinkLength=Math.hypot(C.inputOffset,C.inputOffsetY);
 const coilSolid=formers+2*wireArea*(helixLength+inputLinkLength+C.outputOffsetY);
 const stemStart=C.bottom+C.rise/2-M.vessel.floor;
 // End-contact overlap is below 0.0001 mm of liquid height in either vessel.
 return (L.thermal.volumeML*1000+bar+bead+coilSolid-probes*tipClearance-
  pins*pinClearance-stemArea*stemStart)/(area-probes-pins-stemArea);
}

export function mechanicalModel(variant) {
 const L=G.layouts[variant],parts={};
 const add=(id,kind,center,shape)=>parts[id]={id,kind,center:[...center],...shape};
 const K=M.knob,B=M.button,S=M.stirrer,V=M.vessel;
 for(const id of ['current','temperature','reference','sensitivity','input']) {
  const p=L.controls[id],range=G[id],face=p[2]-K.bodyHeight/2-K.gap;
  add(id,'knob',p,{radius:K.radius,low:-K.bodyHeight/2,high:K.top,
   sweepRadius:Math.hypot(K.radius+K.ridgeRadial/2,K.ridgeTangential/2),
   motion:{type:'rotation',min:0,max:(range.max-range.min)/range.pitch,
    angleScale:-2*Math.PI,angleOffset:Math.PI/2,unit:'turn',setting:[range.min,range.max]}});
  add(id+'-collar','ring',[p[0],p[1],face+K.collarHeight/2],
   {inner:K.collarInner,outer:K.collarOuter,height:K.collarHeight});
 }
 add('power','cylinder',L.controls.power,{radius:B.radius,height:B.height,axis:'z',
  low:-B.height/2,high:B.height/2,sweepRadius:B.radius,
  motion:{type:'translation',min:0,max:B.travel,unit:'mm',axis:[0,0,-1]}});
 const P=L.controls.power;
 add('power-bezel','ring',[P[0],P[1],P[2]-B.bezelBelowCenter],
  {inner:B.bezelInner,outer:B.bezelOuter,height:B.bezelHeight});
 const [x,y,z]=L.well.center,R=L.well.radius,D=L.well.depth;
 add('well-floor','cylinder',[x,y,z+V.floor/2],{radius:R+V.wall,height:V.floor,axis:'z'});
 add('well-wall','ring',[x,y,z+D/2],{inner:R,outer:R+V.wall,height:D});
 add('well-rim','ring',[x,y,z+D],{inner:R-V.rimInnerInset,outer:R+V.rimOuterExtra,height:V.rimHeight});
 // Solid support geometry is shared by construction and fixed-lead tests.
 // RTD lead routes have NO intentional joint with these support solids.
 add('probe-crossbar','box',[x,y+18,z+D+18],
  {size:[2*R+32,12,7],role:'probe-support'});
 for(const [name,sign] of [['diode',-1],['sensor',1]]) {
  add('support-post-'+name,'cylinder',[x+sign*(R+10),y+18,z+(D+18)/2],
   {radius:3,height:D+18,axis:'z',role:'probe-support'});
  add('probe-clamp-'+name,'box',[x+sign*M.probe.offset,y+5,z+D+18],
   {size:[17,30,5],role:'probe-support'});
  // Sheath/clamp attachments are intentional; the RTD extensions are separate.
  add(name+'-sheath','cylinder',[x+sign*M.probe.offset,y,z+M.probe.tipAboveWell+(D+18)/2],
   {radius:M.probe.radius,height:D+18,axis:'z'});
 }
 const N=M.bypass,ny=y+N.offsetY,nz=z+N.height;
 add('ntc-body','cylinder',[x,ny,nz],{radius:N.radius,height:N.length,axis:'x'});
 for(const [suffix,sign] of [['left',-1],['right',1]]) {
  const length=N.pinOffset-N.length/2,top=z+D+N.pinAboveRim;
  add('ntc-link-'+suffix,'cylinder',[x+sign*(N.length/2+length/2),ny,nz],
   {radius:N.leadRadius,height:length,axis:'x'});
  add('ntc-pin-'+suffix,'cylinder',[x+sign*N.pinOffset,ny,(nz+top)/2],
   {radius:N.leadRadius,height:top-nz,axis:'z'});
 }
 const C=M.rtdCoil;
 for(const [name,side] of [['bath',-1],['probe',1]]) {
  const cx=x+side*C.offsetX,cy=y+C.offsetY,top=z+D+C.aboveRim;
  add('rtd-former-'+name,'ring',[cx,cy,z+C.formerBottom+C.formerHeight/2],
   {inner:C.formerInner,outer:C.formerOuter,height:C.formerHeight,axis:'z'});
  const inX=x+side*(C.offsetX-C.radius-C.inputOffset),outX=x+side*(C.offsetX-C.radius);
  add('rtd-input-'+name,'cylinder',[inX,cy+C.inputOffsetY,(z+C.bottom+top)/2],
   {radius:C.wireRadius,height:top-z-C.bottom,axis:'z',role:'rtd-lead'});
  add('rtd-output-'+name,'cylinder',[outX,cy+C.outputOffsetY,(z+C.bottom+C.rise+top)/2],
   {radius:C.wireRadius,height:top-z-C.bottom-C.rise,axis:'z',role:'rtd-lead'});
 }
 add('stirrer','cylinder',[x,y,z+S.aboveWell],{radius:S.radius,height:S.length,axis:'x',
  low:-S.radius,high:S.radius,sweepRadius:Math.hypot(S.length/2,S.radius),
  motion:{type:'rotation',min:0,max:2*Math.PI,angleScale:1,angleOffset:0,unit:'rad'}});
 return {parts,releaseMM:M.releaseMM};
}

// Signed AABB separating-axis overlap: positive penetration, zero tangency,
// negative separation. For conservative swept boxes this is an upper bound.
export function signedBoxOverlap(a,b) {
 return Math.min(...[0,1,2].flatMap(i=>[a.max[i]-b.min[i],b.max[i]-a.min[i]]));
}
export function sweptBounds(part,radius=part.sweepRadius,low=part.low,high=part.high) {
 const [x,y,z]=part.center;
 const travel=part.motion?.type==='translation'?part.motion.max:0;
 return {min:[x-radius,y-radius,z+low-travel],max:[x+radius,y+radius,z+high]};
}
