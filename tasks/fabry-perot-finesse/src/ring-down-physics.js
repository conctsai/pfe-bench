import {RD} from './ring-down-geometry.js';
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const quantize=(x,q)=>Math.round(x/q)*q;
export const adc=v=>quantize(clamp(v,0,RD.detector.fullScaleV),RD.detector.quantumV);
const add=(a,b)=>[a[0]+b[0],a[1]+b[1]];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const mul=(a,b)=>[a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]];
const scale=(a,s)=>[a[0]*s,a[1]*s];
const divide=(a,b)=>{const d=b[0]**2+b[1]**2;return [(a[0]*b[0]+a[1]*b[1])/d,(a[1]*b[0]-a[0]*b[1])/d];};
const exp=(p,t)=>{const r=Math.exp(p[0]*t);return r===0?[0,0]:[r*Math.cos(p[1]*t),r*Math.sin(p[1]*t)];};

export function makeRingCavity(seed){
 let rng=seed>>>0;
 const random=()=>{rng=(rng+0x6d2b79f5)>>>0;let a=rng;a=Math.imul(a^(a>>>15),a|1);a^=a+Math.imul(a^(a>>>7),a|61);return ((a^(a>>>14))>>>0)/4294967296;};
 const R1=.99910+.00055*random(),R2=.99900+.00055*random(),roundTripPowerSurvival=.99990-.00015*random();
 const desiredMm=460+70*random(),nmPerV=1.35+.30*random(),resonanceV=-.65+1.30*random();
 // Choose a real longitudinal mode of the 1064 nm laser. The microscopic
 // remainder is part of the SAME length used by the ruler, geometry and phase.
 const halfWaveMm=RD.wavelengthNm*1e-6/(2*RD.n);
 const resonanceLengthMm=Math.round(desiredMm/halfWaveMm)*halfWaveMm;
 const lengthZeroMm=resonanceLengthMm-resonanceV*nmPerV*1e-6;
 const q=Math.sqrt(R1*R2*roundTripPowerSurvival),datumMm=20+12*random(),darkV=.035+.035*random(),inputPowerW=.00063+.00007*random();
 // The field is normalized to its on-resonance circulating value. Recover
 // real transmitted power using the two mirror transmissions and one-pass
 // propagation survival; the receiver gain is not chosen to hide mirror loss.
 const peakTransmission=(1-R1)*(1-R2)*Math.sqrt(roundTripPowerSurvival)/(1-q)**2;
 const gainV=inputPowerW*peakTransmission*RD.detector.responsivityAPerW*RD.detector.transimpedanceOhm;
 return Object.freeze({R1,R2,roundTripPowerSurvival,q,lengthZeroMm,resonanceLengthMm,nmPerV,datumMm,darkV,inputPowerW,gainV});
}
export const physicalLength=(device,piezoV)=>device.lengthZeroMm+device.nmPerV*piezoV*1e-6;
export function modeAt(device,piezoV){
 const lengthMm=physicalLength(device,piezoV),rtUs=2*RD.n*lengthMm/RD.cMmUs;
 const phi=4*Math.PI*RD.n*(lengthMm-device.resonanceLengthMm)*1e6/RD.wavelengthNm;
 const q=device.q,lambda=[Math.log(q)/rtUs,phi/rtUs];
 const equilibrium=divide([1-q,0],[1-q*Math.cos(phi),-q*Math.sin(phi)]);
 // Dominant longitudinal-mode envelope. Its DC scattering is the exact
 // round-trip geometric series, and its free pole is log(q exp(i phi))/T.
 // -lambda * equilibrium normalizes the driven mode to that scattering field.
 // T ~3 ns << field lifetime ~4 us: other longitudinal poles are unresolved.
 return {lengthMm,rtUs,phi,lambda,equilibrium,forcing:scale(mul(lambda,equilibrium),-1)};
}
export const airyPower=(phase,q)=>(1-q)**2/((1-q*Math.cos(phase))**2+(q*Math.sin(phase))**2);
// Private oracle used by the world only. F is the actual Airy FSR/FWHM,
// not the high-finesse approximation pi*sqrt(q)/(1-q).
export const airyFinesse=q=>Math.PI/(2*Math.asin((1-q)/(2*Math.sqrt(q))));

// RC integral for an exponential input exp(p*t), with zero initial output.
function rcKernel(p,dt,tau){
 const denominator=[1+p[0]*tau,p[1]*tau],a=exp(p,dt),b=Math.exp(-dt/tau);
 if(Math.hypot(...denominator)<1e-9)return [b*dt/tau,0];
 return divide([a[0]-b,a[1]],denominator);
}
function realKernel(rate,dt,tau){
 const den=1+rate*tau;
 return Math.abs(den)<1e-9?Math.exp(-dt/tau)*dt/tau:(Math.exp(rate*dt)-Math.exp(-dt/tau))/den;
}
export function gateAfter(initial,commandAmplitude,dtUs){
 const sigma=-1/RD.switch.amplitudeTauUs,delta=initial.drive-commandAmplitude;
 const drive=commandAmplitude+delta*Math.exp(sigma*dtUs),r=Math.exp(-dtUs/RD.detector.gateTauUs);
 const gate=initial.gate*r+commandAmplitude**2*(1-r)
  +2*commandAmplitude*delta*realKernel(sigma,dtUs,RD.detector.gateTauUs)
  +delta**2*realKernel(2*sigma,dtUs,RD.detector.gateTauUs);
 return {drive,gate};
}

// Exact propagator for constant mechanical detuning over this interval:
// E'=(command-E)/tau_E, A'=lambda*A+forcing*E,
// tau_PD V'=V_dark+gain*|A|^2-V. No stored/pre-scripted waveform or lifetime display.
export function propagate(initial,mode,commandAmplitude,dtUs,device){
 if(dtUs===0)return {...initial};
 const sigma=-1/RD.switch.amplitudeTauUs,constant=scale(mode.equilibrium,commandAmplitude);
 const switched=divide(scale(mode.forcing,initial.drive-commandAmplitude),[sigma-mode.lambda[0],-mode.lambda[1]]);
 const free=sub(sub([initial.ar,initial.ai],constant),switched);
 const coefficients=[constant,switched,free],rates=[[0,0],[sigma,0],mode.lambda];
 let field=[0,0],filteredPower=0;
 for(let i=0;i<3;i++){
  field=add(field,mul(coefficients[i],exp(rates[i],dtUs)));
  for(let j=0;j<=i;j++){
   const c=mul(coefficients[i],[coefficients[j][0],-coefficients[j][1]]);
   const p=[rates[i][0]+rates[j][0],rates[i][1]-rates[j][1]];
   filteredPower+=(i===j?1:2)*mul(c,rcKernel(p,dtUs,RD.detector.tauUs))[0];
  }
 }
 const r=Math.exp(-dtUs/RD.detector.tauUs);
 const pd=initial.pd*r+device.darkV*(1-r)+device.gainV*filteredPower;
 return {ar:field[0],ai:field[1],pd,...gateAfter(initial,commandAmplitude,dtUs)};
}

// Falling edge of the *measured optical gate*, not the button event. An initially
// rising monitor can still have a later falling crossing after the command falls.
export function fallingTriggerUs(initial,commandAmplitude,threshold,durationUs){
 if(durationUs<=0||initial.drive<=commandAmplitude)return null;
 const at=t=>gateAfter(initial,commandAmplitude,t);
 const slope=t=>{const a=at(t);return a.drive*a.drive-a.gate;};
 let peak=0;
 if(slope(0)>0){
  let a=0,b=Math.min(durationUs,2);
  if(slope(b)>0)return null;
  for(let i=0;i<50;i++){const c=(a+b)/2;if(slope(c)>0)a=c;else b=c;}
  peak=(a+b)/2;
 }
 if(at(peak).gate<threshold||at(durationUs).gate>threshold)return null;
 let a=peak,b=Math.min(durationUs,Math.max(2,peak));
 if(at(b).gate>threshold)return null;
 for(let i=0;i<52;i++){const c=(a+b)/2;if(at(c).gate>threshold)a=c;else b=c;}
 return (a+b)/2;
}
export function modeRadii(lengthMm){
 const zR=.5*Math.sqrt(lengthMm*(2*RD.rocMm-lengthMm));
 const waist=Math.sqrt(RD.wavelengthNm*1e-6*zR/(Math.PI*RD.n));
 return {waistMm:waist,at:f=>waist*Math.sqrt(1+((f-.5)*lengthMm/zR)**2)};
}
