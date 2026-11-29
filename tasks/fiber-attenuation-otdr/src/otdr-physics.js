import {O} from './otdr-geometry.js';

export const flightSeconds=km=>2*O.groupIndex*km*1000/O.cMps;
export const distanceKm=seconds=>seconds*O.cMps/(2*O.groupIndex*1000);
export const roundTripRatio=oneWayLossDb=>10**(-2*oneWayLossDb/10);

// Unit-height rectangular optical pulse convolved with a causal, unit-area
// first-order receiver impulse response. All flight and integration times are s.
export function pulseResponse(seconds,pulseNs,tauNs=O.receiverTauNs) {
 if(seconds<=0)return 0;
 const width=pulseNs*1e-9,tau=tauNs*1e-9;
 return seconds<width?-Math.expm1(-seconds/tau)
  :-Math.expm1(-width/tau)*Math.exp(-(seconds-width)/tau);
}
export const deadZoneKm=pulseNs=>distanceKm((pulseNs+8*O.recoveryTauNs)*1e-9);

// Exact spatial integral of beta * exp(-2 alpha x) * pulseResponse(t-2nx/c).
// Piecewise integration avoids a fictitious point-pulse or a pre-drawn slope.
export function rayleighSegment(seconds,pulseNs,segment) {
 const {startKm:start,endKm:end,lossBeforeDb,alphaDbKm,backscatterPerKm}=segment;
 const q=distanceKm(seconds),w=distanceKm(pulseNs*1e-9);
 const h=distanceKm(O.receiverTauNs*1e-9),k=alphaDbKm*Math.LN10/5-(segment.backscatterLogSlopePerKm??0);
 const hi=Math.min(end,q);
 if(hi<=start)return 0;
 const integral=(a,b)=>b<=a?0:Math.exp(-k*(a-start))
  *(Math.abs(k)<1e-12?b-a:-Math.expm1(-k*(b-a))/k);
 // Integral of exp(-k(x-start)) exp(-(edge-x)/h), x <= edge.
 const tail=(a,b,edge)=>{
  if(b<=a)return 0;
  const rate=1/h-k;
  return Math.exp(-k*(b-start)-(edge-b)/h)
   *(-Math.expm1(-rate*(b-a)))/rate;
 };
 const tailEnd=Math.min(hi,q-w),riseStart=Math.max(start,q-w);
 const area=-Math.expm1(-w/h)*tail(start,tailEnd,q-w)
  +integral(riseStart,hi)-tail(riseStart,hi,q);
 return backscatterPerKm*roundTripRatio(lossBeforeDb)*Math.max(0,area);
}

// Reciprocity of the same adiabatic LP01 mode: ∫|E|⁴dA = 1/(π w²).
export const modeRadiusAt=(device,x)=>(device.modeRadiusUm??4.5)*Math.exp(
 -(device.modeRadiusSlopePerKm??0)*x-(device.modeCurvaturePerKm2??0)*x*x/2);
export const backscatterAt=(device,x)=>device.backscatterPerKm*((device.modeRadiusUm??4.5)/modeRadiusAt(device,x))**2;
export function orientedEvents(device) {
 if(!device.reverse)return device.events??[];
 return [...(device.events??[])].reverse().map(e=>({...e,distanceKm:device.lengthKm-e.distanceKm,backscatterFactor:1/(e.backscatterFactor??1)}));
}
export function fiberSegments(device) {
 if(device.modeCurvaturePerKm2) {
  const edges=[0,device.lengthKm,...(device.events??[]).map(e=>e.distanceKm)];
  for(let x=.01;x<device.lengthKm;x+=.01)edges.push(x);
  edges.sort((a,b)=>a-b);
  const unique=edges.filter((x,i)=>!i||x-edges[i-1]>1e-8),segments=[];
  for(let i=0;i<unique.length-1;i++){
   const a=unique[i],b=unique[i+1],x0=a,x1=b;
   const before=(device.events??[]).filter(e=>device.reverse?e.distanceKm>=b:e.distanceKm<=a);
   const local=(device.events??[]).filter(e=>e.distanceKm<=x0);
   const beta0=backscatterAt(device,device.reverse?x1:x0)*local.reduce((v,e)=>v*(e.backscatterFactor??1),1);
   const logSlope=(Math.log(backscatterAt(device,x1))-Math.log(backscatterAt(device,x0)))/(b-a)*(device.reverse?-1:1);
   const start=device.reverse?device.lengthKm-b:a;
   segments.push({startKm:O.launchKm+start,endKm:O.launchKm+start+b-a,
    lossBeforeDb:O.launchDbKm*O.launchKm+O.spliceLossDb+device.attenuationDbKm*start+before.reduce((v,e)=>v+e.lossDb,0),
    alphaDbKm:device.attenuationDbKm,backscatterPerKm:beta0,backscatterLogSlopePerKm:logSlope});
  }
  return segments.sort((a,b)=>a.startKm-b.startKm);
 }
 const events=orientedEvents(device),end=O.launchKm+device.lengthKm;
 let start=O.launchKm,loss=O.launchDbKm*O.launchKm+O.spliceLossDb;
 let betaJump=device.reverse?(device.events??[]).reduce((v,e)=>v*(e.backscatterFactor??1),1):1;
 const segments=[];
 for(const event of [...events,{distanceKm:device.lengthKm,lossDb:0,backscatterFactor:1}]) {
  const next=O.launchKm+event.distanceKm;
  segments.push({startKm:start,endKm:Math.min(next,end),lossBeforeDb:loss,
   alphaDbKm:device.attenuationDbKm,
   backscatterPerKm:backscatterAt(device,device.reverse?device.lengthKm-(start-O.launchKm):start-O.launchKm)*betaJump,
   backscatterLogSlopePerKm:(device.reverse?-1:1)*2*(device.modeRadiusSlopePerKm??0)});
  loss+=device.attenuationDbKm*(next-start)+event.lossDb;
  betaJump*=event.backscatterFactor??1;start=next;
 }
 return segments;
}
export function rayleighRatio(seconds,pulseNs,device) {
 return rayleighSegment(seconds,pulseNs,{
  startKm:0,endKm:O.launchKm,lossBeforeDb:0,
  alphaDbKm:O.launchDbKm,backscatterPerKm:O.rayleighPerKm
 })+fiberSegments(device).reduce((sum,segment)=>sum+rayleighSegment(seconds,pulseNs,segment),0);
}
export function returnRatio(seconds,pulseNs,device,connected=true) {
 let ratio=O.launchReflectance*(pulseResponse(seconds,pulseNs)
  +O.recoveryFraction*pulseResponse(seconds,pulseNs,O.recoveryTauNs));
 if(!connected)return ratio;
 const leadLoss=O.launchDbKm*O.launchKm;
 const events=orientedEvents(device);
 const endLoss=leadLoss+O.spliceLossDb+device.attenuationDbKm*device.lengthKm
  +events.reduce((sum,e)=>sum+e.lossDb,0);
 const fresnel=((O.endIndex-1)/(O.endIndex+1))**2;
 ratio+=rayleighRatio(seconds,pulseNs,device)
  +O.spliceReflectance*roundTripRatio(leadLoss)
   *pulseResponse(seconds-flightSeconds(O.launchKm),pulseNs)
  +fresnel*roundTripRatio(endLoss)
   *pulseResponse(seconds-flightSeconds(O.launchKm+device.lengthKm),pulseNs);
 let before=leadLoss+O.spliceLossDb;
 for(const event of events) {
  const loss=before+device.attenuationDbKm*event.distanceKm;
  ratio+=event.reflectance*roundTripRatio(loss)*
   (pulseResponse(seconds-flightSeconds(O.launchKm+event.distanceKm),pulseNs)
    +.015*pulseResponse(seconds-flightSeconds(O.launchKm+event.distanceKm),pulseNs,O.recoveryTauNs));
  before+=event.lossDb;
 }
 return ratio;
}
export function detectorRatio(seconds,pulseNs,device,connected=true) {
 return Math.min(O.saturationRatio,O.darkRatio+returnRatio(seconds,pulseNs,device,connected));
}
export const returnDb=ratio=>Number((Math.round(10*Math.log10(ratio)/O.dbQuantum)*O.dbQuantum).toFixed(2));
