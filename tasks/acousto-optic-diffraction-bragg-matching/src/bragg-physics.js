import {B,radians} from './bragg-geometry.js';
import {clamp,quantize} from './physics.js';

// exp(-iH) applied to the central incident mode. Real symmetric Jacobi
// eigensystem: unitary propagation, not a fitted angular acceptance curve.
export function propagateModes(diagonal,coupling) {
 const n=diagonal.length,A=diagonal.map((d,i)=>Array.from({length:n},(_,j)=>
  i===j?d:Math.abs(i-j)===1?coupling:0));
 const V=diagonal.map((_,i)=>Array.from({length:n},(_,j)=>Number(i===j)));
 for(let sweep=0;sweep<40;sweep++) {
  let largest=0;
  for(let p=0;p<n-1;p++)for(let q=p+1;q<n;q++) {
   const off=A[p][q];largest=Math.max(largest,Math.abs(off));
   if(Math.abs(off)<1e-13)continue;
   const tau=(A[q][q]-A[p][p])/(2*off);
   const t=(tau>=0?1:-1)/(Math.abs(tau)+Math.hypot(1,tau));
   const c=1/Math.hypot(1,t),s=t*c;
   A[p][p]-=t*off;A[q][q]+=t*off;A[p][q]=A[q][p]=0;
   for(let k=0;k<n;k++) {
    if(k!==p&&k!==q) {
     const x=A[k][p],y=A[k][q];
     A[k][p]=A[p][k]=c*x-s*y;A[k][q]=A[q][k]=s*x+c*y;
    }
    const x=V[k][p],y=V[k][q];V[k][p]=c*x-s*y;V[k][q]=s*x+c*y;
   }
  }
  if(largest<1e-12)break;
 }
 const incident=(n-1)/2;
 return V.map(row=>{
  let re=0,im=0;
  for(let j=0;j<n;j++) {
   const a=row[j]*V[incident][j];re+=a*Math.cos(A[j][j]);im-=a*Math.sin(A[j][j]);
  }
  return re*re+im*im;
 });
}

// Flux-normalized scalar coupled waves in a uniform, AR-coated slab.
// H_mm = d (k_y,m - k_y,0); H_m,m+1 = kappa*d. The off-diagonal
// coupling follows acoustic strain ~ sqrt(RF power). Optical Doppler shifts
// and elastic anisotropy are neglected (one characterized acoustic mode).
export function braggField({speed,frequencyMHz,angleDeg,powerW,laser=true,
 mountZeroDeg=0,wavelengthNm=B.wavelengthNm,index=B.index,
 interactionMm=B.interactionMm,halfOrders=B.optical.halfOrders}) {
 const phi=radians(angleDeg-mountZeroDeg),lambda=wavelengthNm*1e-9;
 const d=interactionMm*1e-3,k=2*Math.PI*index/lambda,K=2*Math.PI*frequencyMHz*1e6/speed;
 const kx0=2*Math.PI/lambda*Math.sin(phi),ky0=Math.sqrt(k*k-kx0*kx0);
 const modes=Array.from({length:2*halfOrders+1},(_,i)=>{
  const m=i-halfOrders,kx=kx0+m*K,ky=Math.sqrt(k*k-kx*kx);
  // Difference of squares avoids cancellation of two optical wavenumbers.
  const detuning=-(2*kx0*m*K+(m*K)**2)/(ky+ky0);
  return {m,kx,ky,detuning};
 });
 const g=B.optical.couplingAt064W*Math.sqrt(Math.max(0,powerW)/.64)*interactionMm/B.interactionMm;
 const powers=propagateModes(modes.map(o=>o.detuning*d),g);
 const entryLocalX=-interactionMm/2*Math.tan(phi);
 const entry=[0,-interactionMm/(2*Math.cos(phi))];
 const transform=(x,y)=>[x*Math.cos(phi)-y*Math.sin(phi),x*Math.sin(phi)+y*Math.cos(phi)];
 const middle=transform(entryLocalX+interactionMm/2*kx0/ky0,0);
 const orders=modes.map((o,i)=>{
  const sinOut=index*o.kx/k,propagates=Math.abs(sinOut)<1;
  const external=propagates?Math.asin(sinOut)-phi:null;
  const exit=transform(entryLocalX+interactionMm/2*(kx0/ky0+o.kx/o.ky),interactionMm/2);
  const lensX=propagates?exit[0]+(B.lensY-B.pivot[1]-exit[1])*Math.tan(external):null;
  const focusX=propagates?B.lensFocalMm*Math.tan(external):null;
  return {m:o.m,internal:Math.asin(o.kx/k),external,exit,lensX,focusX,
   powerMw:laser&&propagates?B.optical.inputMw*powers[i]:0};
 });
 return {orders,entry,middle,phi,g,diagonal:modes.map(o=>o.detuning*d),
  Q:2*Math.PI*lambda*d/(index*(speed/(frequencyMHz*1e6))**2)};
}

// Gaussian collection through three disjoint focal-plane apertures. There
// is no position camera or latent centroid readout in this apparatus.
function erf(x) {
 const s=Math.sign(x),a=Math.abs(x),t=1/(1+.3275911*a);
 return s*(1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t*Math.exp(-a*a));
}
export function collectedPower(orders) {
 const sigma=B.optical.focusSigmaMm;
 return B.detector.windows.map(([lo,hi])=>orders.reduce((sum,o)=>{
  if(o.focusX===null||Math.abs(o.lensX)>B.lensRadius)return sum;
  const fraction=(erf((hi-o.focusX)/(Math.SQRT2*sigma))-erf((lo-o.focusX)/(Math.SQRT2*sigma)))/2;
  return sum+o.powerMw*clamp(fraction,0,1);
 },0));
}
export function diodeDisplay(powers) {
 const {fullScaleMw:fs,bits,resolutionMw:q}=B.detector,levels=2**bits-1;
 return powers.map(p=>quantize(Math.round(clamp(p/fs,0,1)*levels)/levels*fs,q));
}
