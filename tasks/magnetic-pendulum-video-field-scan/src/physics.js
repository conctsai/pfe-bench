import {G} from './geometry.js';
export const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
export const quantize=(x,q)=>Math.round(x/q)*q;
export const omega0=Math.sqrt(G.gravity/G.lengthM);

// An effective eddy-current loop: emf = -B h thetaDot, i = emf/R.
// Lenz torque = B h i, hence c_mag = B^2 h^2/R (N m s).
// Slots increase the loop resistance and reduce its flux-area derivative h.
export function damping(device,plate,fieldMT) {
 const p=device[plate], B=fieldMT/1000;
 const magneticC=B*B*p.fluxSlopeM2*p.fluxSlopeM2/p.resistanceOhm;
 return {magneticC,gamma:p.airGamma+magneticC/(2*G.inertiaKgM2)};
}
export function additionalDecay(device,fieldMT) {
 return (damping(device,'solid',fieldMT).gamma-damping(device,'solid',0).gamma)
  -(damping(device,'slotted',fieldMT).gamma-damping(device,'slotted',0).gamma);
}
export function dampedFrequency(gamma) {
 if (!(gamma>=0 && gamma<omega0)) throw Error('Underdamped range required');
 return Math.sqrt(omega0*omega0-gamma*gamma);
}
export function motion(launchDeg,time,gamma) {
 const w=dampedFrequency(gamma), e=Math.exp(-gamma*time);
 return {
  thetaDeg:launchDeg*e*(Math.cos(w*time)+gamma/w*Math.sin(w*time)),
  velocityDegS:-launchDeg*e*omega0*omega0/w*Math.sin(w*time)
 };
}
// Only positive turning points (one per complete period) are logged.
export function positivePeak(index,launchDeg,gamma) {
 const time=index*2*Math.PI/dampedFrequency(gamma);
 return {index,time,amplitude:launchDeg*Math.exp(-gamma*time)};
}
export function displayPeak(peak) {
 return peak ? {index:peak.index,time:quantize(peak.time,G.timeQuantumS),
  amplitude:quantize(peak.amplitude,G.angleQuantumDeg)} : null;
}
export function fieldAfter(fieldMT,targetMT,seconds) {
 const next=targetMT+(fieldMT-targetMT)*Math.exp(-seconds/G.fieldTauS);
 // The regulator's dead band is half the Hall-display quantum.
 return Math.abs(next-targetMT)<G.fieldQuantumMT/2 ? targetMT : next;
}
export function logSlope(first,last) {
 if (!first || !last || !(last.time>first.time) || !(first.amplitude>0 && last.amplitude>0))
  throw Error('Two positive peaks at different times are required');
 return Math.log(first.amplitude/last.amplitude)/(last.time-first.time);
}
export function generateSpecimen(seed) {
 let s=seed>>>0;
 const random=()=>{
  s=(s+0x6d2b79f5)>>>0;
  let x=s; x=Math.imul(x^(x>>>15),x|1);
  x^=x+Math.imul(x^(x>>>7),x|61);
  return ((x^(x>>>14))>>>0)/4294967296;
 };
 const resistance=.0035+.0015*random();
 return {
  solid:{airGamma:.004+.004*random(),fluxSlopeM2:.010,resistanceOhm:resistance},
  slotted:{airGamma:.005+.004*random(),fluxSlopeM2:.0075,
   resistanceOhm:resistance*(7+7*random())},
  prescribedFieldMT:250+Math.floor(71*random())
 };
}
