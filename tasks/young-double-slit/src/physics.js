// Lengths are millimetres; angles are degrees. No renderer dependencies.
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const rad = x => x * Math.PI / 180;
export const quantize = (x, q) => Math.round(x / q) * q;
export const wavelengthMM = nm => nm * 1e-6;
export function fringePitch(wavelengthNm, distanceMM, spacingMM) {
 return wavelengthMM(wavelengthNm) * distanceMM / spacingMM;
}
export function inferSpacing(wavelengthNm, distanceMM, pitchMM) {
 return wavelengthMM(wavelengthNm) * distanceMM / pitchMM;
}
const sinc = x => Math.abs(x) < 1e-9 ? 1 : Math.sin(x) / x;

// Screen coordinates (u,v) are tangent to the real yawed plane, not a
// projection onto a plane normal to the bench. Prepare only optical constants
// here: the returned function evaluates the same rays for pixels and pickup.
export function opticalPattern(setup, specimen) {
 const {distanceMM:L, slitOffsetMM:s, screenYawDeg:yaw, foilYawDeg:chi=0, wavelengthNm} = setup;
 const {spacingMM:d, widthMM:a, heightMM:h=.12} = specimen;
 const c=Math.cos(rad(yaw)), sn=Math.sin(rad(yaw)), lambda=wavelengthMM(wavelengthNm);
 const fc=Math.cos(rad(chi)),fs=Math.sin(rad(chi)),beamRadius=1.8;
 // Same physical slits, rigidly rotated: the illuminating Gaussian samples
 // their actual transverse positions, not their in-plane coordinates.
 const e1=Math.exp(-(((s-d*fc/2)/beamRadius)**2));
 const e2=Math.exp(-(((s+d*fc/2)/beamRadius)**2));
 return (u,v=0)=>{
  const x=u*c-s, q=L+u*sn, r=Math.hypot(x,q,v);
  const rMinus=Math.hypot(q+d*fs/2,x+d*fc/2,v);
  const rPlus=Math.hypot(q-d*fs/2,x-d*fc/2,v);
  // Incoming plane-wave phase differs at the two longitudinally separated
 // apertures. Omitting -d*sin(chi) would create a spurious large order offset.
  const pathDifference=2*d*(x*fc+q*fs)/(rMinus+rPlus)-d*fs;
  const tangentPhase=(x*fc+q*fs)/r-fs;
  const envelope=sinc(Math.PI*a*tangentPhase/lambda)**2 * sinc(Math.PI*h*v/(lambda*r))**2;
  const interference=(e1*e1+e2*e2+2*e1*e2*Math.cos(2*Math.PI*pathDifference/lambda))/4;
  const incidence=Math.max(0,(q*c-x*sn)/r);
  // Thin-aperture scalar Kirchhoff obliquity: incoming and outgoing ray
 // cosines relative to the REAL mask normal. It changes irradiance, not d.
  const maskObliquity=Math.max(0,(fc+(q*fc-x*fs)/r)/2)**2;
  return clamp(envelope*interference*(L*L/(r*r))*incidence*maskObliquity,0,1);
 };
}
export function patternAt(u, setup, specimen, v=0) {
 return opticalPattern(setup,specimen)(u,v);
}

// Kept as an independently useful single-slit far-field envelope.
export function verticalEnvelope(v, distanceMM, wavelengthNm, heightMM) {
 return sinc(Math.PI * heightMM * v / Math.hypot(distanceMM, v) / wavelengthMM(wavelengthNm)) ** 2;
}

// The screen-contact field stop is 0.04 x 0.20 mm. A fixed collection factor
// for the frosted screen is part of the relative-photometer calibration.
// Composite Simpson integration in BOTH native screen coordinates precedes
// quantization. No pixel colour, fitted pitch or hidden target enters a count.
export function detectorCounts(positionMM, setup, specimen, apertureMM=.04, apertureHeightMM=.20) {
 if (!setup.power) return 0;
 let sum=0;
 const weights=[1,4,2,4,1], intensity=opticalPattern(setup,specimen);
 for(let i=0;i<5;i++)for(let j=0;j<5;j++)sum+=weights[i]*weights[j]*
  intensity(positionMM+(i-2)*apertureMM/4,(j-2)*apertureHeightMM/4);
 return Math.round(1000*sum/144);
}

// Mechanical audit: Z-up oriented solid boxes, in mm. Rounded hardware uses
// declared circumscribed envelopes; a clear envelope certifies a clear solid.
const poseFields=['distanceMM','slitOffsetMM','screenYawDeg','probeMM'];
const poseCopy=s=>Object.fromEntries(poseFields.map(k=>[k,s[k]??0]));
const onScreen=b=>['carriage','head','probe'].includes(b.motion);
const onHead=b=>['head','probe'].includes(b.motion);
export function placeMechanicalBox(b,s) {
 const angle=rad(b.fixedYawDeg??0)-(onHead(b)?rad(s.screenYawDeg??0):0);
 const c=Math.cos(angle),sn=Math.sin(angle),p=[...b.at];
 if(b.motion==='probe')p[0]+=s.probeMM??0;
 // Specimen-holder orientation is fixed on the carriage; the lead screw
 // still translates it along WORLD X, not along the rotated foil tangent.
 const shiftX=b.motion==='slit'?(s.slitOffsetMM??0):0;
 return {center:[b.base[0]+shiftX+c*p[0]-sn*p[1],
  b.base[1]+sn*p[0]+c*p[1]-(onScreen(b)?s.distanceMM??0:0),b.base[2]+p[2]],
  half:b.size.map(x=>x/2),axes:[[c,sn,0],[-sn,c,0],[0,0,1]]};
}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export function mechanicalBoxGap(a,b) {
 // For boxes rotating only about Z these five SAT axes are complete.
 // Negative gap is minimum translational penetration, including containment.
 const d=b.center.map((x,i)=>x-a.center[i]);
 let gap=-Infinity,axis=null;
 for(const n of [a.axes[0],a.axes[1],b.axes[0],b.axes[1],[0,0,1]]) {
  const radius=q=>q.half.reduce((sum,h,i)=>sum+h*Math.abs(dot(n,q.axes[i])),0);
  const g=Math.abs(dot(d,n))-radius(a)-radius(b);
  if(g>gap){gap=g;axis=n;}
 }
 return {gap,axis};
}
export function mechanicalPairs(bodies) {
 const out=[];
 for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++) {
  const a=bodies[i],b=bodies[j];
  // A compound rigid part cannot collide with itself. Only the specifically
  // named bearing/journal interfaces are exempt between different parts.
  if(a.motion===b.motion || a.mates?.includes(b.id) || b.mates?.includes(a.id))continue;
  out.push([i,j]);
 }
 return out;
}
function projectedTravel(a,b,n,from,to,mid) {
 const change=k=>to[k]-from[k],xy=Math.hypot(n[0],n[1]);
 const sameHead=onHead(a)&&onHead(b)&&a.base.every((x,i)=>x===b.base[i]);
 if(sameHead) {
  // Work in their common rotating frame. Shared translation/yaw cancel.
  const angle=-rad(mid.screenYawDeg);
  return Math.abs((Number(a.motion==='probe')-Number(b.motion==='probe'))*
   change('probeMM')*(n[0]*Math.cos(angle)+n[1]*Math.sin(angle)));
 }
 let speed=Math.abs((Number(onScreen(a))-Number(onScreen(b)))*change('distanceMM')*n[1]);
 speed+=Math.abs((Number(a.motion==='slit')-Number(b.motion==='slit'))*change('slitOffsetMM')*n[0]);
 for(const q of [a,b])if(onHead(q)) {
  const dx=q.motion==='probe'?Math.max(Math.abs(from.probeMM),Math.abs(to.probeMM)):0;
  const r=Math.hypot(Math.abs(q.at[0])+dx+q.size[0]/2,Math.abs(q.at[1])+q.size[1]/2);
  speed+=Math.abs(rad(change('screenYawDeg')))*r*xy;
  if(q.motion==='probe') {
   const angle=-rad(mid.screenYawDeg);
   const projection=change('screenYawDeg')===0?Math.abs(n[0]*Math.cos(angle)+n[1]*Math.sin(angle)):xy;
   speed+=Math.abs(change('probeMM'))*projection;
  }
 }
 return speed;
}
export function sweptMechanicalClearance(bodies,start,end,{tolerance=1e-4}={}) {
 const from=poseCopy(start),to=poseCopy(end),pairs=mechanicalPairs(bodies);
 let penetration=0,upper=0,clearance=Infinity,peakPair=null,closestPair=null,samples=0;
 const sample=t=>{
  if(++samples>100000)throw Error('Mechanical sweep failed to converge');
  const s=Object.fromEntries(poseFields.map(k=>[k,from[k]+t*(to[k]-from[k])]));
  const boxes=bodies.map(b=>placeMechanicalBox(b,s));
  const gaps=pairs.map(([i,j])=>{
   const g=mechanicalBoxGap(boxes[i],boxes[j]);
   if(g.gap<clearance){clearance=g.gap;closestPair=[bodies[i].id,bodies[j].id];}
   if(-g.gap>penetration){penetration=-g.gap;peakPair=[bodies[i].id,bodies[j].id];}
   return g;
  });
  return {s,gaps};
 };
 sample(0);sample(1);
 function interval(lo,hi,depth) {
  const {s,gaps}=sample((lo+hi)/2);
  let bound=0;
  for(let k=0;k<pairs.length;k++) {
   const [i,j]=pairs[k],g=gaps[k];
   // Fixed-axis support projections can change by at most this amount.
   // This tests the entire interval, not just endpoints or fixed samples.
   const motion=projectedTravel(bodies[i],bodies[j],g.axis,from,to,s)*(hi-lo)/2;
   bound=Math.max(bound,-g.gap+motion);
  }
  if(bound<=penetration+tolerance) {upper=Math.max(upper,bound);return;}
  if(depth===40)throw Error('Unresolved mechanical sweep');
  const mid=(lo+hi)/2;interval(lo,mid,depth+1);interval(mid,hi,depth+1);
 }
 interval(0,1,0);
 return {penetration:Math.max(0,penetration),penetration_upper_bound:Math.max(0,upper,penetration),
  clearance:Number.isFinite(clearance)?clearance:null,peak_pair:peakPair,closest_pair:closestPair,
  samples,pairs:pairs.length,tolerance_mm:tolerance};
}
export function createClearanceRecorder(bodies,initial,{tolerance=1e-4}={}) {
 let previous=poseCopy(initial),report=null;
 function observe(next,step=0) {
  const now=poseCopy(next),r=sweptMechanicalClearance(bodies,previous,now,{tolerance});
  const old=report;
  report={max_recorded_penetration:Math.max(old?.max_recorded_penetration??0,r.penetration),
   max_recorded_penetration_upper_bound:Math.max(old?.max_recorded_penetration_upper_bound??0,r.penetration_upper_bound),
   min_recorded_clearance:Math.min(old?.min_recorded_clearance??Infinity,r.clearance??Infinity),
   peak_step:r.penetration>(old?.max_recorded_penetration??0)?step:old?.peak_step??0,
   peak_pair:r.penetration>(old?.max_recorded_penetration??0)?r.peak_pair:old?.peak_pair??null,
   sweep_samples:(old?.sweep_samples??0)+r.samples,observations:(old?.observations??0)+1,
   collider_count:bodies.length,checked_pair_count:r.pairs,sweep_tolerance_mm:tolerance,
   last_sweep:r};
  previous=now;return structuredClone(report);
 }
 observe(initial);
 return {observe,snapshot:()=>structuredClone(report)};
}
