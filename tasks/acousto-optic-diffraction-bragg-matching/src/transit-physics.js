import {T,collectorCenter} from './transit-geometry.js';
import {clamp,quantize} from './physics.js';
import {propagateModes} from './bragg-physics.js';

// A square RF gate drives two causal first-order systems: the mixer envelope
// and the piezoelectric amplitude. Times here are microseconds, NOT seconds.
export function gateResponse(t,width,piezo=false){
 if(t<=0||t>width+40*T.pulse.piezoTauUs)return 0;
 const a=T.pulse.rfTauUs,b=T.pulse.piezoTauUs;
 const step=u=>u<=0?0:piezo?1-(b*Math.exp(-u/b)-a*Math.exp(-u/a))/(b-a):1-Math.exp(-u/a);
 return Math.max(0,step(t)-step(t-width));
}
export function driveAmplitude(pulses,timeS,piezo=false){
 let a=0;
 for(const p of pulses)a+=Math.sqrt(p.powerW)*gateResponse((timeS-p.timeS)*1e6,p.widthUs,piezo);
 return a;
}
export function strainAt(model,pulses,timeS,xMm){
 if(xMm<0||xMm>T.cell.lengthMm)return 0;
 return Math.exp(-T.optical.amplitudeLossPerMm*xMm)
  *driveAmplitude(pulses,timeS-xMm*.001/model.speed,true);
}

// Uniform-slab scalar coupled waves, fixed near-Bragg incidence. Use a LUT
// only for the local strain -> power calculation, NOT for arrival times.
// Each LUT row is a unitary optical propagation; linear interpolation also
// conserves flux. This is a thick pulsed cell, without a goniometer or CCD.
export function makeTransitOptics(speed,couplingAt1W=.9,halfOrders=T.optical.halfOrders,tableSteps=256){
 const k0=2*Math.PI/(T.wavelengthNm*1e-9),k=T.index*k0;
 const K=2*Math.PI*T.frequencyMHz*1e6/speed,phi=T.cell.yawRad,d=T.cell.depthMm*.001;
 const kx0=k0*Math.sin(phi),ky0=Math.sqrt(k*k-kx0*kx0);
 const modes=Array.from({length:2*halfOrders+1},(_,i)=>{
  const m=i-halfOrders,kx=kx0+m*K,ky=Math.sqrt(k*k-kx*kx);
  return {m,kx,ky,diagonal:-(2*kx0*m*K+(m*K)**2)/(ky+ky0)*d,
   beta:Math.asin(kx/k),alpha:Math.asin(kx/k0)};
 });
 const table=Array.from({length:tableSteps+1},(_,j)=>propagateModes(modes.map(o=>o.diagonal),couplingAt1W*j/tableSteps));
 const interpolate=(a,index)=>{
  const q=clamp(a,0,1)*tableSteps,i=Math.min(tableSteps-1,Math.floor(q)),f=q-i;
  return table[i][index]*(1-f)+table[i+1][index]*f;
 };
 const center=collectorCenter(),phi0=T.cell.yawRad;
 const orders=modes.map(o=>{
  const theta=o.alpha-phi0,exit=[T.cell.depthMm/2*Math.tan(o.beta),T.cell.depthMm/2];
  // Intersect the outgoing ray with the actual lens plane (normal to +Y in
  // the lab), then use the calibrated thin-lens focal projection.
  const dir=[Math.sin(o.alpha),Math.cos(o.alpha)],normal=[Math.sin(phi0),Math.cos(phi0)];
  const l=((center[0]-exit[0])*normal[0]+(center[1]-exit[1])*normal[1])/(dir[0]*normal[0]+dir[1]*normal[1]);
  const lens=[exit[0]+l*dir[0],exit[1]+l*dir[1]],focusX=T.optical.focalMm*Math.tan(theta);
  return {...o,theta,exit,lens,focusX};
 });
 const one=orders.find(o=>o.m===1),[lo,hi]=T.optical.apertureMm;
 const erf=x=>{const s=Math.sign(x),a=Math.abs(x),t=1/(1+.3275911*a);
  return s*(1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t*Math.exp(-a*a));};
 const sigma=T.optical.focusSigmaMm;
 const collection=.5*(erf((hi-one.focusX)/(Math.SQRT2*sigma))-erf((lo-one.focusX)/(Math.SQRT2*sigma)));
 return {speed,orders,halfOrders,collection,tableSteps,
  firstAt:a=>interpolate(a,halfOrders+1),powersAt:a=>orders.map((_,i)=>interpolate(a,i))};
}

// Integrate the illuminated acoustic overlap over the Gaussian beam, not a
// step at its centre. Outside the finite crystal no diffraction is possible.
// The <6e-7 omitted Gaussian tails remain in the zero order.
export const beamQuadrature=Object.freeze(Array.from({length:81},(_,i)=>{
 const u=-5+i/8;return Object.freeze({u,weight:Math.exp(-u*u/2)/Math.sqrt(2*Math.PI)/8*(i===0||i===80?.5:1)});
}));
export function firstOrderPower(model,pulses,timeS,beamMm,laser=true){
 if(!laser)return 0;
 let sum=0;
 for(const {u,weight} of beamQuadrature){
  const x=beamMm+u*T.optical.beamSigmaMm;
  if(x>=0&&x<=T.cell.lengthMm)sum+=weight*model.firstAt(strainAt(model,pulses,timeS,x));
 }
 return T.optical.inputMw*model.collection*sum;
}
export function opticalPowers(model,pulses,timeS,beamMm,laser=true){
 const out=model.orders.map(()=>0);if(!laser)return out;
 let weightSum=0;
 for(const {u,weight} of beamQuadrature){
  weightSum+=weight;
  const p=model.powersAt(strainAt(model,pulses,timeS,beamMm+u*T.optical.beamSigmaMm));
  for(let i=0;i<out.length;i++)out[i]+=weight*p[i]*T.optical.inputMw;
 }
 out[model.halfOrders]+=(1-weightSum)*T.optical.inputMw;return out;
}
const adcMax=2**T.detector.bits-1;
export const voltageFromAdc=n=>n===null?null:quantize(n/adcMax*T.detector.fullScaleV,.001);

// Sample a *real triggered acquisition*. beforeState(t) supplies the actual
// beam trajectory and shutter at that physical time. The electronics skew
// is deliberately uncalibrated; it is never part of the displayed readout.
export function acquireScope({model,pulses,triggerS,untilS,delayUs,beforeState}){
 const {minUs,maxUs,sampleUs:dt}=T.scope,n=Math.round((maxUs-minUs)/dt)+1;
 const rf=Array(n).fill(null),pd=Array(n).fill(null),decay=Math.exp(-dt/T.detector.tauUs);
 let v=0,clipped=false,last=-1;
 for(let i=0;i<n;i++){
  const t=triggerS+(minUs+i*dt)*1e-6;
  if(t>untilS+1e-12)break;
  const mid=t-(delayUs+dt/2)*1e-6,s=beforeState(mid);
  const input=T.detector.gainVperMw*firstOrderPower(model,pulses,mid,s.beamMm,s.laser);
  v=v*decay+input*(1-decay);
  const ch1=driveAmplitude(pulses,t,false)**2;
  clipped ||= v>T.detector.fullScaleV||ch1>T.detector.fullScaleV;
  rf[i]=Math.round(clamp(ch1/T.detector.fullScaleV,0,1)*adcMax);
  pd[i]=Math.round(clamp(v/T.detector.fullScaleV,0,1)*adcMax);last=i;
 }
 const peak=a=>voltageFromAdc(Math.max(0,...a.filter(x=>x!==null)));
 return {rf,pd,last,complete:last===n-1,clipped,peakRfV:peak(rf),peakPdV:peak(pd),
  minUs,maxUs,sampleUs:dt,triggerS};
}
export function cursorSample(scope,timeUs){
 const i=Math.round((timeUs-scope.minUs)/scope.sampleUs);
 return {rfV:voltageFromAdc(scope.rf[i]??null),pdV:voltageFromAdc(scope.pd[i]??null)};
}
