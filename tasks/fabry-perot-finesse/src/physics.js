import {G} from './geometry.js';
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const quantize=(x,q)=>Math.round(x/q)*q;
export const fsrNm=()=>G.wavelengthNm/(2*G.refractiveIndex);
export function airy(phase,reflectivity){
 const f=4*reflectivity/(1-reflectivity)**2;
 return 1/(1+f*Math.sin(phase/2)**2);
}
export function phaseAt(displacementNm,localGapNm=0){
 const lengthNm=G.gapMm*1e6+displacementNm+localGapNm;
 return 2*Math.PI*(lengthNm%fsrNm())/fsrNm();
}
// Gauss–Chebyshev quadrature of a uniformly illuminated circular pupil.
// Its 1-D projected density is 2 sqrt(1-u²)/pi. µrad × mm = nm.
const pupilNodes=Array.from({length:128},(_,i)=>{
 const a=(i+1)*Math.PI/129;return [Math.cos(a),2/129*Math.sin(a)**2];
});
export function pupilTransmission(x,settings,device){
 const tilt=Math.hypot(settings.tiltX+device.tiltX,settings.tiltY+device.tiltY);
 const spread=tilt*settings.pupil;
 const phase=phaseAt(x+device.phaseNm);
 const scale=2*Math.PI*spread/fsrNm();
 let sum=0;
 for(const [u,w] of pupilNodes)sum+=w*airy(phase+scale*u,device.R);
 return sum;
}
export function localTransmission(x,yMm,zMm,settings,device){
 const wedge=(settings.tiltX+device.tiltX)*yMm+(settings.tiltY+device.tiltY)*zMm;
 return airy(phaseAt(x+device.phaseNm,wedge),device.R);
}
export function apertureTransmission(x,settings,device){
 const a=G.apertureNm/2;
 return (pupilTransmission(x-a,settings,device)+4*pupilTransmission(x,settings,device)+pupilTransmission(x+a,settings,device))/6;
}
// Five-point Gauss–Laguerre integration of a causal RC photoreceiver.
// I(x) = integral exp(-u) I_static(x-v*tau*u) du; no synthetic peak labels.
const lagNodes=[
 [.263560319718,.521755610583],[1.413403059107,.398666811083],
 [3.596425771041,.075942449682],[7.085810005859,.003611758680],
 [12.640800844276,.000023369972]
];
export function voltageAt(x,settings,device,moving=false,fromStop=false){
 if(!settings.shutterOpen)return device.darkV;
 let transmission;
 if(moving){
  transmission=0;
  for(const [u,w] of lagNodes){
   let prior=x-G.scan.speed*G.detector.tauS*u;
   if(fromStop)prior=Math.max(G.scan.min,prior);
   transmission+=w*apertureTransmission(prior,settings,device);
  }
 }else transmission=apertureTransmission(x,settings,device);
 return device.darkV+device.gainV*transmission;
}
export const digitize=v=>quantize(clamp(v,0,G.detector.fullScaleV),G.detector.quantumV);

// Private grading oracle: actual swept linewidth, not the ideal coating formula.
// The reference policy never receives this function's output or device parameters.
export function effectiveFinesse(settings,device){
 const s={...settings,shutterOpen:true};
 const period=fsrNm(),dx=period/192;
 const f=x=>voltageAt(x,s,device,true);
 let p=0,peak=-Infinity;
 for(let i=0;i<192;i++){const v=f(i*dx);if(v>peak){peak=v;p=i*dx;}}
 let a=p-dx,b=p+dx;
 for(let i=0;i<38;i++){
  const c=a+(b-a)/3,d=b-(b-a)/3;
  if(f(c)<f(d))a=c;else b=d;
 }
 p=(a+b)/2;peak=f(p);
 const half=device.darkV+(peak-device.darkV)/2;
 function crossing(direction){
  let inner=p,outer=p;
  for(let i=0;i<193;i++){outer+=direction*dx;if(f(outer)<=half)break;inner=outer;}
  if(f(outer)>half)return NaN;
  for(let i=0;i<34;i++){
   const mid=(inner+outer)/2;
   if(f(mid)>half)inner=mid;else outer=mid;
  }
  return (inner+outer)/2;
 }
 return period/(crossing(1)-crossing(-1));
}
