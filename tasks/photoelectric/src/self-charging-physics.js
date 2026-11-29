import {gauss} from './physics.js';
import {G,LINES,rad,lineAngle} from './self-charging-geometry.js';
export const C=299792458, E_CHARGE=1.602176634e-19;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const GRATING_EFFICIENCY=Object.freeze([.23,.25,.26,.22,.20]);
// Maximum error <1.6e-7; no fitted apparatus data are used in the ray integral.
export function erf(x) {
 const sign=Math.sign(x),v=Math.abs(x),t=1/(1+.3275911*v);
 return sign*(1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t*Math.exp(-v*v));
}
export function traceSpectrum(s,n=64) {
 const empty=()=>({fraction:0,sites:[]});
 if(!s.power)return LINES.map(empty);
 const alpha=rad(s.angle),w=G.beamWaist;
 return LINES.map(nm=>{
  const delta=alpha-rad(lineAngle(nm)),slope=Math.tan(delta);
  // Intersections of the *same rays* with the front/back bored tube and cathode.
  const a=Math.cos(alpha)+Math.sin(alpha)*slope;
  const planes=[[G.radius,G.pupilRadius],[G.radius+G.throatLength,G.pupilRadius],[G.radius+G.cathodeDepth,G.cathodeRadius]];
  let lo=-s.slitWidth/2,hi=s.slitWidth/2;
  for(const [d,r] of planes){lo=Math.max(lo,(-r-d*slope)/a);hi=Math.min(hi,(r-d*slope)/a);}
  if(hi<=lo)return empty();
  const blockedLo=s.shutterPosition,blockedHi=blockedLo+G.shutterWidth;
  const intervals=[[lo,Math.min(hi,blockedLo)],[Math.max(lo,blockedHi),hi]].filter(([l,h])=>h>l);
  const hist=new Float64Array(16);let fraction=0;
  for(const [l,h] of intervals)for(const q of gauss(n)){
   const y=l+(h-l)*q.x;
   const zlim=Math.sqrt(Math.max(0,Math.min(...planes.map(([d,r])=>r*r-(d*slope+a*y)**2))));
   const weight=(h-l)*q.w*Math.sqrt(2/Math.PI)/w*Math.exp(-2*y*y/(w*w))*erf(Math.SQRT2*zlim/w);
   fraction+=weight;
   const yc=(G.radius+G.cathodeDepth)*slope+a*y;
   let zsum=0;const samples=[];
   for(const zq of gauss(8)){const z=zlim*zq.x,k=zq.w*Math.exp(-2*z*z/(w*w));samples.push([Math.hypot(yc,z),k]);zsum+=k;}
   for(const [r,k] of samples)hist[Math.min(15,Math.floor(r/G.cathodeRadius*16))]+=weight*k/zsum;
  }
  return {fraction,sites:Array.from(hist,(weight,i)=>({r:(i+.5)*G.cathodeRadius/16,weight:fraction?weight/fraction:0})).filter(p=>p.weight>0)};
 });
}
// Transverse velocity occupies a uniform disk. Its displaced landing disk is
// clipped by the actual finite circular collector, not by an arbitrary cutoff.
export function diskAcceptance(displacementRadius,collectorRadius,siteRadius) {
 const D=displacementRadius,R=collectorRadius,r=siteRadius;
 if(D<1e-14)return r<=R?1:0;
 if(r>=D+R)return 0;
 if(r<=Math.abs(D-R))return Math.min(1,R*R/(D*D));
 const a=Math.acos(clamp((r*r+R*R-D*D)/(2*r*R),-1,1));
 const b=Math.acos(clamp((r*r+D*D-R*R)/(2*r*D),-1,1));
 const triangle=Math.sqrt(Math.max(0,(-r+R+D)*(r+R-D)*(r-R+D)*(r+R+D)));
 return clamp((R*R*a+D*D*b-triangle/2)/(Math.PI*D*D),0,1);
}
export function collection(E,U,sites,n=24) {
 if(E<=0||U>=E||!sites.length)return 0;
 const lo=Math.max(0,U),rmax=Math.max(...sites.map(p=>p.r));
 const maxShift=lo>0?2*G.gap*Math.sqrt(E-lo)/Math.sqrt(lo):Infinity;
 if(maxShift+rmax<=G.collectorRadius)return ((E-lo)/E)**2;
 let integral=0;
 for(const q of gauss(n)){
  const normal=lo+(E-lo)*q.x;
  const D=2*G.gap*Math.sqrt(E-normal)/(Math.sqrt(normal)+Math.sqrt(Math.max(0,normal-U)));
  const accept=sites.reduce((sum,p)=>sum+p.weight*diskAcceptance(D,G.collectorRadius,p.r),0);
  integral+=q.w*(E-lo)*2*(E-normal)/(E*E)*accept;
 }
 return integral;
}
export function emissionCoefficients(device,optics) {
 return LINES.map((nm,i)=>{
  const photonEnergy=device.h*C/(nm*1e-9),E=photonEnergy/E_CHARGE-device.phi;
  // The high-work-function collector cannot photoemit in the supported source
  // energy range. An uncalibrated electrode contact potential is not modeled.
  if(photonEnergy/E_CHARGE>=G.collectorWorkEv)throw Error('Collector emission outside this apparatus calibration');
  const photons=device.linePower[i]*1e-6*GRATING_EFFICIENCY[i]*optics[i].fraction*G.filmTransmission/photonEnergy;
  return {E,strength:E_CHARGE*photons*device.yieldPerEv2,sites:optics[i].sites};
 });
}
export function currents(U,reset,beams) {
 let photo=0;
 // A zero-temperature free-electron phase-space model: p(K)=2K/E²,
 // Lambertian emission p(mu)=2mu, and available emitting phase space ∝ E².
 // Consequently a sufficiently wide planar collector gives I=A(E-U)_+².
 for(const b of beams)if(b.E>0&&b.strength>0)photo+=b.strength*b.E*b.E*collection(b.E,U,b.sites);
 const leakage=U/G.inputOhm,bleed=reset?U/G.resetOhm:0;
 return {photo,leakage,bleed,net:photo-leakage-bleed};
}
export function integrateCircuit(s,beams,offset,seconds,maxStep=1/120) {
 let left=seconds;
 while(left>1e-12){
  const conductance=1/G.inputOhm+(s.reset?1/G.resetOhm:0);
  const stiffness=(conductance+beams.reduce((v,b)=>v+2*b.strength*Math.max(0,b.E-s.retardingV),0))/G.capacitanceF;
  const dt=Math.min(left,maxStep,.20/Math.max(1,stiffness));
  const u=s.retardingV,c1=currents(u,s.reset,beams);
  const c2=currents(u+dt*c1.net/(2*G.capacitanceF),s.reset,beams);
  const c3=currents(u+dt*c2.net/(2*G.capacitanceF),s.reset,beams);
  const c4=currents(u+dt*c3.net/G.capacitanceF,s.reset,beams);
  const photo=dt*(c1.photo+2*c2.photo+2*c3.photo+c4.photo)/6;
  const loss=dt*(c1.leakage+c1.bleed+2*(c2.leakage+c2.bleed+c3.leakage+c3.bleed)+c4.leakage+c4.bleed)/6;
  const next=u+(photo-loss)/G.capacitanceF;
  s.retardingV=next;
  s.photoChargeC+=photo;s.lostChargeC+=loss;
  const start=offset-u,end=offset-next,decay=Math.exp(-dt/G.meterTau);
  s.meterV=end+(s.meterV-start)*decay-(end-start)/dt*G.meterTau*(-Math.expm1(-dt/G.meterTau));
  left-=dt;
 }
}
export function meterReading(s) {
 return {volts:Math.round(s.meterV/G.voltageQuantum)*G.voltageQuantum,
  overload:Math.abs(s.meterV)>5,resolution:G.voltageQuantum,
  angle:Math.round(s.angle/G.angleQuantum)*G.angleQuantum,
  angleSet:Math.round(s.angleSet/G.angleQuantum)*G.angleQuantum,
  slitWidth:Math.round(s.slitWidth*100)/100,power:s.power,reset:s.reset,
  shutter:s.shutter,moving:Math.abs(s.angleSet-s.angle)>1e-8};
}
