import {G} from './design-geometry.js';
export const rad=d=>d*Math.PI/180;
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const nearest=(x,q)=>Math.round(x/q)*q;

// A lossless linear retarder rotates the Stokes vector about
// n=(cos 2alpha,sin 2alpha,0). With E1 slow (+delta), n x S has
// first component +sin(2alpha)*s3 in the stipulated (+Y,-Z) basis.
export function transmittedFraction(stokes,encoder,calibration) {
 const alpha=rad(encoder-calibration.plateZero),beta=rad(calibration.analyzerAxis);
 const c=Math.cos(2*alpha),s=Math.sin(2*alpha),d=rad(calibration.retardance);
 const cd=Math.cos(d),sd=Math.sin(d),dot=c*stokes[0]+s*stokes[1];
 const x=cd*stokes[0]+(1-cd)*c*dot+sd*s*stokes[2];
 const y=cd*stokes[1]+(1-cd)*s*dot-sd*c*stokes[2];
 const leak=1/calibration.extinction;
 return ((1+leak)+(1-leak)*(Math.cos(2*beta)*x+Math.sin(2*beta)*y))/2;
}

// Equal-area detector cells, 4x4 subpixel quadrature at the pupil edge.
// The fixed 4f relay has magnification -1: the pupil coordinates invert.
// Source normalization precedes aperture masking; clipping cannot add power.
export function pupilWeights(aperture=Math.min(G.retarderRadius,G.analyzerRadius,G.lensRadius)) {
 const n=G.pixels,pitch=G.sensorWidth/n,weights=new Float64Array(n*n);
 let normalization=0;
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  let incident=0,passed=0;
  for(let b=0;b<4;b++)for(let a=0;a<4;a++){
   const y=-(i+(a+.5)/4-n/2)*pitch,z=-(j+(b+.5)/4-n/2)*pitch;
   const r2=y*y+z*z;
   const w=r2<=G.beamRadius**2?Math.exp(-2*r2/G.waist**2):0;
   incident+=w;if(r2<=aperture**2)passed+=w;
  }
  normalization+=incident;weights[j*n+i]=passed;
 }
 for(let k=0;k<weights.length;k++)weights[k]/=normalization;
 return weights;
}

// Optical energy in mW*s = mJ. Every displayed pixel and the SUM readout
// come from the same integrated charge, 14-bit ADC and fixed bias correction.
export function digitizePupil(energy,exposure,background,weights) {
 const pixels=new Uint16Array(weights.length),dark=background*exposure/weights.length;
 let sum=0,saturated=0;
 for(let k=0;k<weights.length;k++){
  const charge=G.biasADU+G.gain*(energy*weights[k]+dark);
  const adu=clamp(Math.round(charge),0,G.adcMax);
  pixels[k]=adu;sum+=adu;if(charge>=G.adcMax-.5)saturated++;
 }
 const power=nearest((sum-G.biasADU*pixels.length)/(G.gain*exposure),.0001);
 return {pixels,power,adcSum:sum,saturated,overload:saturated>0};
}

// Exact integration of a motor's constant velocity demand over one small
// interval. HOLD uses proportional position feedback to that velocity loop.
export function motorStep(angle,omega,demand,dt) {
 const e=Math.exp(-dt/G.motorTau),next=demand+(omega-demand)*e;
 return {angle:angle+demand*dt+(omega-demand)*G.motorTau*(1-e),omega:next};
}
