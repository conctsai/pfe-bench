import {TDR} from './tdr-geometry.js';
import {relaxationModes,incidentAt,rampResponse} from './tdr-hardened.js';

export const INPUTS=Object.freeze(['PROBE','ZERO','STANDARD']);
export const STANDARD_PF=47.000;

// Cascaded source and receiver RC filters. Partial fractions preserve the
// sub-nanosecond port pole without an arbitrary numerical integration step.
function repeatedStep(t,l,r) {
 if(t<=0)return 0;
 if(Math.abs(l-r)<1e-5*Math.max(l,r)) {
  const x=t/((l+2*r)/3);
  if(x<.01) {
   let term=x*x*x/6,sum=term;
   for(let n=4;n<14;n++){term*=x/n;sum+=term;}
   return Math.exp(-x)*sum;
  }
  return 1-Math.exp(-x)*(1+x+x*x/2);
 }
 return (l*l*(-Math.expm1(-t/l))+r*(r-2*l)*(-Math.expm1(-t/r))+
  t*(l-r)*Math.exp(-t/r))/(l-r)**2;
}
function receiverRamp(t,modes,riseS,receiverS) {
 if(!receiverS)return rampResponse(t,modes,riseS);
 if(Math.abs(riseS-receiverS)<1e-7*Math.max(riseS,receiverS))
  return modes.reduce((sum,m)=>sum+m.K*repeatedStep(t,m.tauS,(riseS+receiverS)/2),0);
 return (riseS*rampResponse(t,modes,riseS)-receiverS*rampResponse(t,modes,receiverS))/(riseS-receiverS);
}
function repeatedIncident(t,widthUs,r) {
 const T=widthUs*1e-6;
 const f=t=>t<=0?0:t*(1+Math.exp(-t/r))-2*r*(-Math.expm1(-t/r));
 return TDR.incidentV/T*(f(t)-2*f(t-T)+f(t-2*T));
}
export function instrumentPoint(timeUs,widthUs,ciF,branches,cal) {
 const t=timeUs*1e-6,T=widthUs*1e-6,r=cal.riseS,b=cal.receiverS;
 const a=incidentAt(t,widthUs,r);
 const modes=relaxationModes(ciF,branches);
 const ramp=t=>receiverRamp(t,modes,r,b);
 const d=TDR.incidentV/T*(ramp(t)-2*ramp(t-T)+ramp(t-2*T));
 const pickup=!b?a:Math.abs(r-b)<1e-7*Math.max(r,b)?
  repeatedIncident(t,widthUs,(r+b)/2):(r*incidentAt(t,widthUs,r)-b*incidentAt(t,widthUs,b))/(r-b);
 const amplitude=(cal.sourceV??TDR.incidentV)/TDR.incidentV;
 return {incidentMv:amplitude*a*1000,bridgeUv:amplitude*(cal.gain*d+cal.feedthrough*pickup)*1e6};
}
export function instrumentTrace(widthUs,ciF,branches,cal,points=181,jitterUs=0) {
 return Array.from({length:points},(_,i)=>{
  const timeUs=(-.15+3*i/(points-1))*widthUs;
  return {timeUs,...instrumentPoint(timeUs+jitterUs,widthUs,ciF,branches,cal)};
 });
}
