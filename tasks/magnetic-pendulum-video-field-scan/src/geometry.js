// Mechanical dimensions in mm, angles in degrees, time in seconds. Z is up.
const freeze = o => {
 if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); }
 return o;
};
export const G = freeze({
 gravity:9.80665,
 lengthM:.320,
 inertiaKgM2:.0128,
 plate:{width:100,height:80,thickness:2,slotWidth:5,slotCount:6,slotDepth:65,densityKgM3:2700},
 // Paired insulating zirconia pucks replace the mass and polar moment removed by the slots.
 ballast:{radiusMm:4,columnMm:30,densityKgM3:6000},
 gapMm:16,
 poleWidthMm:264,
 poleHeightMm:22,
 poleDepthMm:24,
 yokeWidthMm:356,
 yokeDepthMm:22,
 coilOffsetMm:156,
 flangeRadiusMm:24,
 amplitudeMinDeg:4,
 amplitudeMaxDeg:12,
 launchMinDeg:4,
 launchMaxDeg:12,
 launchPitchDeg:1,
 fieldMinMT:0,
 fieldMaxMT:400,
 fieldPitchMT:50,
 fieldQuantumMT:.1,
 fieldTauS:.35,
 angleQuantumDeg:.01,
 timeQuantumS:.001,
 logCapacity:12,
 toleranceAbs:.0015,
 toleranceRel:.035,
 layouts:{
  bench:{
   baseCenter:[535,15,12],baseSize:[790,320,24],
   pivot:[385,20,480],plateCenter:[385,20,160],
   console:[755,-115,24],consoleSize:[290,90,302],
   screen:[755,-162,246],screenSize:[254,116],
   controls:{field:[681,-166,141],launch:[825,-166,141],
    magnet:[647,-166,73],plate:[719,-166,73],reset:[791,-166,73],release:[863,-166,73]},
   spare:[553,27,245],plaque:[553,23,372]
  },
  module:{
   baseCenter:[602,5,12],baseSize:[764,310,24],
   pivot:[432,30,480],plateCenter:[432,30,160],
   console:[801,-95,24],consoleSize:[252,122,424],
   screen:[801,-158,307],screenSize:[222,122],
   controls:{field:[742,-162,178],launch:[860,-162,178],
    magnet:[717,-162,90],plate:[773,-162,90],reset:[829,-162,90],release:[885,-162,90]},
   spare:[594,38,320],plaque:[530,81,407]
  }
 }
});
export const FRONT = freeze({horizontal:-16,vertical:27,zoom:1.12,target:[563,10,230]});

export function slotBalance() {
 const p=G.plate, b=G.ballast;
 const tooth=(p.width-p.slotCount*p.slotWidth)/(p.slotCount+1);
 const slotCenters=Array.from({length:p.slotCount},(_,i)=>-p.width/2+tooth+p.slotWidth/2+i*(tooth+p.slotWidth));
 const removedMassKg=p.slotCount*p.slotWidth*p.slotDepth*p.thickness*1e-9*p.densityKgM3;
 const centroidZ=-p.height/2+p.slotDepth/2;
 const varianceXZ=slotCenters.reduce((s,x)=>s+x*x,0)/p.slotCount+p.slotWidth**2/12+p.slotDepth**2/12;
 const dz=Math.sqrt(varianceXZ-b.columnMm**2-b.radiusMm**2/2);
 const thicknessMm=removedMassKg/(8*b.densityKgM3*Math.PI*b.radiusMm**2*1e-9);
 const centers=[];
 for(const x of [-b.columnMm,b.columnMm]) for(const z of [centroidZ-dz,centroidZ+dz])
  for(const side of [-1,1]) centers.push([x,side*(p.thickness+thicknessMm)/2,z]);
 return {removedMassKg,centroidZ,varianceXZ,thicknessMm,centers};
}
export const layout = state => G.layouts[state.variant];
export function meterView(state) {
 const p=layout(state).screen;
 return {horizontal:0,vertical:2,zoom:4.6,target:[p[0],p[1]-.5,p[2]]};
}
export function controlsView(state) {
 const p=layout(state).controls;
 return {horizontal:0,vertical:9,zoom:3.4,
  target:[(p.field[0]+p.launch[0])/2,p.field[1]-1,(p.field[2]+p.release[2])/2+12]};
}
export function pendulumView(state) {
 const p=layout(state).plateCenter;
 return {horizontal:-12,vertical:22,zoom:1.5,target:[p[0]+20,p[1]+10.8,p[2]+95]};
}
export function gapView(state) {
 const p=layout(state).plateCenter;
 // Focus on a real pole-shoe top, not on empty space in the gap.
 return {horizontal:-24,vertical:64,zoom:3,target:[p[0]+6,p[1]-20,p[2]-3]};
}
export function cassetteView(state) {
 const p=layout(state).spare;
 return {horizontal:-12,vertical:12,zoom:4.4,target:[p[0],p[1]-1,p[2]-7.5]};
}
export function constantsView(state) {
 const p=layout(state).plaque;
 return {horizontal:0,vertical:4,zoom:5.1,target:[p[0],p[1]-2.2,p[2]]};
}
