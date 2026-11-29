import {COIL, CENTER, MU0} from './physics.js';

// SI internally. Mechanical coordinates and the encoder are in millimetres.
export const PICKUP = Object.freeze({turns:240, inner:3.88, outer:4.12, length:4,
 offset:1.20, resistance:37, inductance:.00050, load:1e6});
export const AREA_MM2 = PICKUP.turns*Math.PI*(PICKUP.inner**2+PICKUP.inner*PICKUP.outer+PICKUP.outer**2)/3;
export const SHUNT = .5000;
export const DT = .0001; // simultaneous 10 ksample/s acquisition
export const TRAVEL = Object.freeze({min:134, max:188, pitch:2, speed:12, acceleration:40});
export const CALIBRATION = Object.freeze({areaMM2:Number(AREA_MM2.toFixed(1)), areaUncertainty:.0015,
 innerDiameter:7.76, outerDiameter:8.24, length:4, offset:1.20, offsetUncertainty:.02,
 shunt:SHUNT, shuntUncertainty:.001, pickupResistance:37, inputResistance:1e6,
 normal:'+Z', positionDatum:'bench top'});
export const V1_DIV = [.02,.05,.1,.2,.5,1,2];
export const V2_DIV = [.00005,.0001,.0002,.0005,.001,.002,.005,.01];
export const TIME_DIV = [.0002,.0005,.001,.002,.005,.01,.02];
const GAUSS = [
 [-.906179845938664,.236926885056189],[-.538469310105683,.478628670499366],
 [0,.568888888888889],[.538469310105683,.478628670499366],[.906179845938664,.236926885056189],
];
const RADIAL = [[-Math.sqrt(3/5),5/9],[0,8/9],[Math.sqrt(3/5),5/9]];
export function filaments(layers=3) {
 const out=[];
 for(let r=0;r<layers;r++)for(let z=0;z<layers;z++)out.push({
  r:(COIL.inner+(r+.5)*(COIL.outer-COIL.inner)/layers)*.001,
  z:(-COIL.depth/2+(z+.5)*COIL.depth/layers)*.001,w:1/(layers*layers)});
 return out;
}
// Neumann's double line integral for two coaxial circular filaments. Integration
// over the common azimuth is analytic; the relative azimuth is periodic quadrature.
export function mutualLoop(R,a,d,azimuths=96) {
 let value=0,dz=0;const step=2*Math.PI/azimuths;
 for(let j=0;j<azimuths;j++) {
  const c=Math.cos((j+.5)*step),rr=R*R+a*a-2*R*a*c+d*d;
  value+=c/Math.sqrt(rr);dz-=c*d/rr**1.5;
 }
 const k=MU0*R*a*step/2;return {value:value*k,dz:dz*k};
}
// DC target is an on-axis POINT measurement, not the pickup's volume average.
export function axialField(z,lowerTurns,upperTurns,current=1.5,layers=3) {
 let B=0,G=0;
 for(const [side,n] of [[-1,lowerTurns],[1,-upperTurns]])for(const f of filaments(layers)) {
  const d=(z-CENTER[2]-side*COIL.separation/2)*.001-f.z;
  const q=f.r*f.r+d*d,k=MU0*n*current*f.w*f.r*f.r/2;
  B+=k/q**1.5;G-=3*k*d/q**2.5;
 }
 return {B,G};
}
export function dcTarget(lowerTurns,upperTurns) {
 let lo=130,hi=190;
 for(let j=0;j<55;j++){const z=(lo+hi)/2;if(axialField(z,lowerTurns,upperTurns).B>0)lo=z;else hi=z;}
 const z0=(lo+hi)/2;return {z0,G:axialField(z0,lowerTurns,upperTurns).G};
}
export function fluxCoefficient(z,lowerTurns,upperTurns,{length=PICKUP.length,radial=true,azimuths=96}={}) {
 let M=0,dMdz=0;
 for(const [side,n] of [[-1,lowerTurns],[1,-upperTurns]])for(const f of filaments())
 for(const [a,wa] of (radial?RADIAL:[[0,2]]))for(const [b,wb] of GAUSS) {
  const r=(4+a*(PICKUP.outer-PICKUP.inner)/2)*.001;
  const d=(z+b*length/2-CENTER[2]-side*COIL.separation/2)*.001-f.z;
  const v=mutualLoop(f.r,r,d,azimuths),w=n*PICKUP.turns*f.w*wa*wb/4;
  M+=w*v.value;dMdz+=w*v.dz;
 }
 return {M,dMdz};
}
// Hermite table of a computed spatial field, NOT a time trace. Its derivative is
// the derivative of the same interpolant used for flux, including during motion.
export function makeFluxMap(lowerTurns,upperTurns) {
 const min=130,step=.5,values=Array.from({length:125},(_,i)=>fluxCoefficient(min+i*step,lowerTurns,upperTurns));
 return z=>{
  const p=Math.max(0,Math.min(values.length-1.0000001,(z-min)/step)),i=Math.floor(p),u=p-i;
  const a=values[i],b=values[i+1],h=step*.001;
  const M=(2*u**3-3*u*u+1)*a.M+(u**3-2*u*u+u)*h*a.dMdz+(-2*u**3+3*u*u)*b.M+(u**3-u*u)*h*b.dMdz;
  const dMdz=((6*u*u-6*u)*a.M+(3*u*u-4*u+1)*h*a.dMdz+(-6*u*u+6*u)*b.M+(3*u*u-2*u)*h*b.dMdz)/h;
  return {M,dMdz};
 };
}
let energy;
export function circuitParameters(lowerTurns,upperTurns) {
 if(!energy) {
  const fs=filaments(),cellRadius=Math.sqrt((COIL.outer-COIL.inner)*COIL.depth/9/Math.PI)*.001*Math.exp(-.25);
  let self=0,mutual=0;
  for(let i=0;i<fs.length;i++)for(let j=0;j<fs.length;j++) {
   const a=fs[i],b=fs[j],w=a.w*b.w;
   // Integrable self-cell singularity regularized by its geometric mean radius.
   self+=w*(i===j?MU0*a.r*(Math.log(8*a.r/cellRadius)-2):mutualLoop(a.r,b.r,a.z-b.z,384).value);
   mutual+=w*mutualLoop(a.r,b.r,COIL.separation*.001+a.z-b.z,192).value;
  }
  energy={self,mutual};
 }
 const copperArea=(COIL.outer-COIL.inner)*COIL.depth*1e-6*.60;
 const Rturn=1.724e-8*2*Math.PI*.090/copperArea;
 return {R:Rturn*(lowerTurns**2+upperTurns**2)+SHUNT,
  L:energy.self*(lowerTurns**2+upperTurns**2)-2*energy.mutual*lowerTurns*upperTurns};
}
// Exact RL advance for one interval with a constant amplitude and frequency.
export function circuitStep(I,phase,amplitude,frequency,R,L,dt) {
 const w=2*Math.PI*frequency,den=R*R+(w*L)**2;
 const steady=p=>amplitude*(R*Math.sin(p)-w*L*Math.cos(p))/den;
 const next=phase+w*dt,current=steady(next)+(I-steady(phase))*Math.exp(-R*dt/L);
 return {current,phase:next%(2*Math.PI),derivative:(amplitude*Math.sin(next)-R*current)/L};
}
export function faraday(flux,current,currentRate,velocityMM) {
 return -flux.M*currentRate-flux.dMdz*velocityMM*.001*current;
}
export const pickupGain=PICKUP.load/(PICKUP.load+PICKUP.resistance);
