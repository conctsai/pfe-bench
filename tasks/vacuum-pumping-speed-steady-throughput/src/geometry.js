// Mechanical coordinates in mm, Z up. Internal cylinder dimensions determine
// the engraved volume; neck/dead volume is separately included, not a scale trick.
const freeze = o => { if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
export const G = freeze({
 pressureMaxPa:100, pressureQuantumPa:.001, pressureDigits:3,
 timeQuantumS:.01, timeDigits:2, markedPa:12,
 valvePitch:.25, inletPitch:.25, knobRadius:23,
 mechanics:{
  penetrationLimitMm:.002,
  valve:{knobRadius:23,shaftRadius:10,shaftLength:53,shaftOffsetZ:-29,boreRadius:10.30},
  inlet:{knobRadius:18,shaftRadius:6,shaftLength:12,shaftOffsetZ:-9,boreRadius:6.30,housingRadius:8},
  button:{radius:11,height:5,strokeMm:.8,bezelInner:11.30,bezelOuter:15,bezelHeight:3,bezelOffsetZ:-3},
  turns:[0,4]
 },
 acceptanceRelative:.04, acceptanceAbsoluteLps:.012,
 layouts:{
  bench:{
   deck:{size:[1040,620,24],center:[600,0,-12]},
   chamber:{axis:'z',center:[360,105,193],innerRadius:102,length:260,wall:4,flangeRadius:124,neckL:.160},
   pump:{center:[916,108,73],size:[180,248,126]},
   console:{center:[657,-172,78],size:[378,210,136],top:147},
   screen:{center:[657,-148,151],size:[330,112]},
   valveBody:[630,105,160],
   controls:{valve:[630,105,252],inlet:[247,-8,158],pump:[528,-245,153],zero:[645,-245,153],sample:[766,-245,153]},
   plate:{center:[360,-5,204],size:[169,76],axis:'y'},
   gaugeHead:[360,105,368],gaugeTauS:.30,inletMaxQ:28
  },
  module:{
   deck:{size:[940,520,54],center:[600,0,27]},
   chamber:{axis:'x',center:[368,78,185],innerRadius:78,length:220,wall:4,flangeRadius:94,neckL:.090},
   pump:{center:[871,105,106],size:[192,238,92]},
   console:{center:[683,-155,104],size:[430,178,96],top:153},
   screen:{center:[683,-136,157],size:[384,96]},
   valveBody:[630,78,181],
   controls:{valve:[630,78,273],inlet:[245,-42,131],pump:[540,-215,159],zero:[681,-215,159],sample:[825,-215,159]},
   plate:{center:[368,-9,192],size:[179,71],axis:'y'},
   gaugeHead:[416,78,305],gaugeTauS:.45,inletMaxQ:20
  }
 }
});
export const layoutFor = variant => G.layouts[variant];
export function chamberVolumeL(variant) {
 const c=layoutFor(variant).chamber;
 return Math.PI*c.innerRadius**2*c.length/1e6+c.neckL;
}

// Positive distances between neighbouring solid envelopes (not hit padding).
export function clearanceReport(variant) {
 const l=layoutFor(variant), c=l.chamber;
 const right=c.center[0]+(c.axis==='x'?c.length/2+12:c.flangeRadius);
 const front=c.center[1]-(c.axis==='x'?c.flangeRadius:c.flangeRadius);
 const consoleBack=l.console.center[1]+l.console.size[1]/2;
 const controls=Object.values(l.controls).slice(2);
 // Each physical button bezel has radius 15 mm (the moving face is 11 mm).
 const buttonGaps=controls.slice(1).map((p,i)=>Math.hypot(p[0]-controls[i][0],p[1]-controls[i][1])-30);
 return {
  chamberToValveMm:l.valveBody[0]-38-right,
  chamberToConsoleMm:front-consoleBack,
  valveToConsoleMm:l.valveBody[1]-42-consoleBack,
  valveWheelToBodyMm:l.controls.valve[2]-3.5-(l.valveBody[2]+44),
  buttonEdgeGapMm:Math.min(...buttonGaps),
  wallThicknessMm:c.wall
 };
}
export const FRONT = freeze({horizontal:13,vertical:34,zoom:.98,target:[600,10,156]});
export const viewOf = (target,zoom,vertical=75,horizontal=0) => ({horizontal,vertical,zoom,target:[...target]});
export const meterView = state => viewOf(layoutFor(state.variant).screen.center,3.25,78);
export const valveView = state => {
 const p=layoutFor(state.variant).valveBody;
 return viewOf([p[0],p[1],p[2]+54],4.1,48,12);
};
export const chamberView = state => viewOf(layoutFor(state.variant).plate.center,3.6,10,0);
export const inletView = state => viewOf(layoutFor(state.variant).controls.inlet,5,63,-8);

// Continuous swept-cylinder certificate, in mm. A full revolution sweeps every
// vertex radius; a plunger stroke expands its axial interval. Triangles are
// clipped to that interval, so neither endpoints nor thin guide walls are skipped.
export function sweptTriangleGap(s, triangle) {
 const lo=Math.min(...triangle.map(p=>p[2])), hi=Math.max(...triangle.map(p=>p[2]));
 const axial=Math.max(s.zMin-hi,lo-s.zMax);
 if(axial>0) return axial;
 let poly=triangle.map(p=>[...p]);
 for(const [z,sign] of [[s.zMin,1],[s.zMax,-1]]) {
  const next=[];
  for(let i=0;i<poly.length;i++) {
   const a=poly[i],b=poly[(i+1)%poly.length], da=sign*(a[2]-z),db=sign*(b[2]-z);
   if(da>=0) next.push(a);
   if((da<0 && db>0)||(da>0 && db<0)) {
    const t=da/(da-db); next.push(a.map((v,j)=>v+t*(b[j]-v)));
   }
  }
  poly=next;
  if(!poly.length) return Math.max(0,axial);
 }
 const points=poly.map(p=>[p[0]-s.x,p[1]-s.y]);
 let area=0,positive=false,negative=false,d2=Infinity;
 for(let i=0;i<points.length;i++) {
  const a=points[i],b=points[(i+1)%points.length],dx=b[0]-a[0],dy=b[1]-a[1];
  const cross=a[0]*b[1]-a[1]*b[0];area+=cross;
  if(cross>1e-10)positive=true;if(cross< -1e-10)negative=true;
  const len=dx*dx+dy*dy,t=len?Math.max(0,Math.min(1,-(a[0]*dx+a[1]*dy)/len)):0;
  d2=Math.min(d2,(a[0]+t*dx)**2+(a[1]+t*dy)**2);
 }
 const inside=Math.abs(area)>1e-10 && !(positive&&negative);
 const radial=(inside?0:Math.sqrt(d2))-s.radius;
 const zGap=Math.max(s.zMin-Math.max(...poly.map(p=>p[2])),Math.min(...poly.map(p=>p[2]))-s.zMax);
 // Negative is a conservative signed-overlap bound (not a rounded pass flag).
 // If either projection separates, the continuous sweep cannot penetrate.
 return Math.max(radial,zGap);
}
export function sweptPairGap(a,b) {
 return Math.max(Math.hypot(a.x-b.x,a.y-b.y)-a.radius-b.radius,a.zMin-b.zMax,b.zMin-a.zMax);
}
