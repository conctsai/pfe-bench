import {G} from './geometry.js';
export const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
export const quantize = (x,q) => Math.round(x/q)*q;

// Local planar Young–Laplace first integral, on BOTH sides of a thin torus.
// SI internally. theta is the liquid tangent angle (0 at the top of the wire).
// Perfect wetting makes the contact line move around the circular wire.
export function meniscusPoint(theta, gammaMNpm, f) {
 const gamma=gammaMNpm*1e-3, R=f.radius*1e-3, a=f.wireRadius*1e-3;
 const rhoG=G.density*G.gravity, ell=Math.sqrt(gamma/rhoG);
 const s=Math.sin(theta), c=Math.cos(theta);
 const h=2*ell*Math.sin(theta/2)-a*c;
 const dh=ell*Math.cos(theta/2)+a*s;
 // Downward force: two contact lines plus hydrostatic pressure on the wet arc.
 // Integrating -p*n over the arc includes full Archimedean buoyancy at theta=0.
 const tension=4*Math.PI*R*gamma*s;
 const pressure=2*Math.PI*R*rhoG*(2*a*h*s-a*a*(Math.PI-theta-s*c));
 const force=tension+pressure;
 const derivative=2*Math.PI*R*(2*gamma*c+rhoG*(2*a*(dh*s+h*c)+2*a*a*c*c));
 return {
  theta, hMm:h*1000, forceMN:force*1000,
  tensionMN:tension*1000, pressureMN:pressure*1000,
  stageMm:(h+force/f.stiffness)*1000,
  dStageDTheta:(dh+derivative/f.stiffness)*1000,
  capillaryLengthMm:ell*1000,
  contactOffsetMm:f.wireRadius*s
 };
}

export function createMeniscus(gammaMNpm, f) {
 if (!(gammaMNpm>0 && f.radius>0 && f.wireRadius>0 && f.stiffness>0))
  throw Error('Nonphysical ring parameters');
 // The stable displacement-controlled branch ends at d(stage)/d(theta)=0.
 // No preset breaking height or synthetic force peak is used.
 let lo=Math.PI/2, hi=Math.PI;
 for(let i=0;i<65;i++) {
  const mid=(lo+hi)/2;
  if(meniscusPoint(mid,gammaMNpm,f).dStageDTheta>0)lo=mid; else hi=mid;
 }
 const fold=meniscusPoint((lo+hi)/2,gammaMNpm,f);
 const entry=meniscusPoint(0,gammaMNpm,f);
 return {gammaMNpm, f, fold, entry};
}

export function equilibrium(stageMm, attached, model) {
 const {gammaMNpm,f,fold,entry}=model;
 // A descending dry ring first touches the bath with its bottom surface.
 const contact=attached || stageMm<=f.wireRadius;
 if(!contact || stageMm>fold.stageMm+1e-9)
  return {attached:false,mode:'air',hMm:stageMm,forceMN:0,theta:null,profile:[]};
 if(stageMm<=entry.stageMm) {
  return {attached:true,mode:'immersed',hMm:stageMm-entry.forceMN/f.stiffness,
   forceMN:entry.forceMN,theta:0,profile:[]};
 }
 let lo=0,hi=fold.theta;
 for(let i=0;i<65;i++) {
  const mid=(lo+hi)/2;
  if(meniscusPoint(mid,gammaMNpm,f).stageMm<stageMm)lo=mid; else hi=mid;
 }
 const p=meniscusPoint((lo+hi)/2,gammaMNpm,f);
 return {attached:true,mode:'bridge',hMm:p.hMm,forceMN:p.forceMN,theta:p.theta,
  profile:meniscusProfile(p.theta,p.capillaryLengthMm),contactOffsetMm:p.contactOffsetMm};
}

// Parametric surface from dz/dx=-tan(psi); allows an overhang past 90 degrees.
// Returns the real radial distance from the contact line and height above bath.
export function meniscusProfile(theta, ellMm, n=52) {
 if(theta<1e-5)return [];
 const integral=t=>Math.log(Math.tan(t/4))+2*Math.cos(t/2);
 const tail=Math.min(.004,theta*.01), first=integral(theta);
 return Array.from({length:n+1},(_,i)=>{
  const psi=theta*Math.pow(tail/theta,i/n);
  return [ellMm*(first-integral(psi)),2*ellMm*Math.sin(psi/2)];
 });
}

// Transducer electronics only. Mechanics are quasi-static while a screw is turned.
export function relax(current,target,seconds,tau=G.meterTau) {
 return target+(current-target)*Math.exp(-seconds/tau);
}

// First-order thin-wire reduction of a measured maximum (theta approximately pi/2).
// All inputs here are public measurements/engraved constants, not an unknown.
export function reducePeak(forceMN, stageMm, f) {
 const R=f.radius*1e-3, a=f.wireRadius*1e-3;
 const h=(stageMm-forceMN/f.stiffness)*1e-3;
 return forceMN/(4*Math.PI*R)-1000*G.density*G.gravity*(a*h-Math.PI*a*a/4);
}
