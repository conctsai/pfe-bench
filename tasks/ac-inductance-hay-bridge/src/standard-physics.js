import {S} from './standard-geometry.js';

export const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export const z=(re=0,im=0)=>({re,im});
const add=(a,b)=>z(a.re+b.re,a.im+b.im), sub=(a,b)=>z(a.re-b.re,a.im-b.im);
const scale=(a,k)=>z(a.re*k,a.im*k);
const mul=(a,b)=>z(a.re*b.re-a.im*b.im,a.re*b.im+a.im*b.re);
const conj=a=>z(a.re,-a.im), cis=a=>z(Math.cos(a),Math.sin(a));
export function divide(a,b) {
 const d=b.re*b.re+b.im*b.im;
 if(!(d>0))throw Error('Invalid complex denominator');
 return z((a.re*b.re+a.im*b.im)/d,(a.im*b.re-a.re*b.im)/d);
}
export function quantize(v,lo,hi,step) {
 return clamp(Number((lo+Math.round((clamp(v,lo,hi)-lo)/step)*step).toFixed(9)),lo,hi);
}
export function standardMH(rotorDeg) {
 return S.self1MH+S.self2MH-2*S.mutualMH*Math.cos(rotorDeg*Math.PI/180);
}
export function rotorForMH(mH) {
 return 180/Math.PI*Math.acos(clamp((S.self1MH+S.self2MH-mH)/(2*S.mutualMH),-1,1));
}
export const visibleMH=angle=>Number(standardMH(angle).toFixed(3));
export function meterReading(v) {
 return Number((Math.round(clamp(v,-S.meterLimitMV,S.meterLimitMV)/S.meterStepMV)*S.meterStepMV).toFixed(2))||0;
}

// Real return network, including the FINITE differential detector resistance.
// [iX,iS]^T = [[1/P+1/Rd,-1/Rd],[-1/Rd,1/Q+1/Rd]] [VB,VC]^T.
export function returnNetwork() {
 const g=1/S.detectorOhm,a=1/S.pOhm+g,d=1/S.qOhm+g,det=a*d-g*g;
 return {bb:d/det,bc:g/det,cc:a/det};
}

// Independent-arm mesh solution. RMS phasors use exp(+j omega t).
// The separate E node is AFTER the lossy reference inductor and BEFORE Rb.
export function comparisonPhasors({L,R,rotorDeg,boxOhm,frequencyHz,power=true}) {
 const n=returnNetwork(),w=2*Math.PI*frequencyHz,ls=standardMH(rotorDeg)*.001;
 const a=z(power?S.sourceRmsV:0),zx=z(R,w*L*.001);
 const zl=z(S.standardLossOhm,w*ls),zs=add(zl,z(boxOhm));
 const u=add(zx,z(n.bb)),v=add(zs,z(n.cc));
 const det=sub(mul(u,v),z(n.bc*n.bc));
 const ix=divide(mul(a,sub(v,z(n.bc))),det);
 const is=divide(mul(a,sub(u,z(n.bc))),det);
 const b=add(scale(ix,n.bb),scale(is,n.bc));
 const c=add(scale(ix,n.bc),scale(is,n.cc));
 const e=add(c,scale(is,boxOhm));
 return {a,b,c,d:z(),e,zx,zl,zs,ix,is,detectorCurrent:scale(sub(b,c),1/S.detectorOhm),difference:sub(b,c)};
}

// A physical two-inductor circuit plus synchronous detector. At each public
// control change the coefficients are piecewise constant, not a scripted trace.
// Both electrical eigenmodes and the lock-in RC integrator are solved exactly.
export function createComparisonCircuit(LmH,R,initial) {
 const n=returnNetwork(),lx=LmH*.001,k=1/S.detectorTauS;
 let epoch=0,phase=0,settings={...initial},segment;
 const instantaneous=(p,angle)=>Math.SQRT2*(p.re*Math.cos(angle)-p.im*Math.sin(angle));
 function makeSegment(q) {
  const ls=standardMH(settings.rotorDeg)*.001;
  const p=comparisonPhasors({L:LmH,R,...settings});
  const aa=-(R+n.bb)/lx,bb=-n.bc/lx,cc=-n.bc/ls;
  const dd=-(S.standardLossOhm+settings.boxOhm+n.cc)/ls;
  const spread=Math.hypot((aa-dd)/2,Math.sqrt(bb*cc));
  const slow=(aa+dd)/2+spread,fast=(aa+dd)/2-spread;
  const delta=[q.ix-instantaneous(p.ix,phase),q.is-instantaneous(p.is,phase)];
  const vf=[((aa-slow)*delta[0]+bb*delta[1])/(fast-slow),
   (cc*delta[0]+(dd-slow)*delta[1])/(fast-slow)];
  const vs=delta.map((v,i)=>v-vf[i]);
  return {ls,p,filter:q.filter,modes:[{rate:fast,v:vf},{rate:slow,v:vs}]};
 }
 segment=makeSegment({ix:0,is:0,filter:z()});
 function at(time) {
  if(!(Number.isFinite(time)&&time>=epoch))throw Error('Circuit time reversed');
  const dt=time-epoch,w=2*Math.PI*settings.frequencyHz,angle=phase+w*dt;
  const decay=Math.exp(-k*dt),p=segment.p;
  let ix=instantaneous(p.ix,angle),is=instantaneous(p.is,angle);
  let filter=add(scale(segment.filter,decay),scale(p.difference,-Math.expm1(-k*dt)));
  // Response of tau dF/dt+F = Q exp((r+jv)t), with zero initial F.
  function forced(Q,r,v) {
   const exponential=scale(cis(v*dt),Math.exp(r*dt));
   return scale(divide(mul(Q,sub(exponential,z(decay))),z(k+r,v)),k);
  }
  // sqrt(2)*vBC*exp(-j theta) = D + conj(D)*exp(-2j theta)
  // plus the two decaying electrical modes, mixed by the same DDS reference.
  filter=add(filter,forced(mul(conj(p.difference),cis(-2*phase)),0,-2*w));
  for(const mode of segment.modes) {
   const e=Math.exp(mode.rate*dt);
   ix+=mode.v[0]*e;is+=mode.v[1]*e;
   const amplitude=(n.bb-n.bc)*mode.v[0]+(n.bc-n.cc)*mode.v[1];
   filter=add(filter,forced(scale(cis(-phase),Math.SQRT2*amplitude),mode.rate,-w));
  }
  const a=settings.power?Math.SQRT2*S.sourceRmsV*Math.cos(angle):0;
  const b=n.bb*ix+n.bc*is,c=n.bc*ix+n.cc*is;
  return {ix,is,a,b,c,e:c+settings.boxOhm*is,d:0,filter,
   phase:((angle%(2*Math.PI))+2*Math.PI)%(2*Math.PI),
   standardFlux:segment.ls*is,energy:.5*lx*ix*ix+.5*segment.ls*is*is};
 }
 function configure(time,next) {
  const previous=at(time);
  // A fast externally driven variometer adjustment preserves linked flux.
  // Winding/box switches preserve current; DDS phase and integrator charge are continuous.
  settings={...next};epoch=time;phase=previous.phase;
  const ls=standardMH(settings.rotorDeg)*.001;
  segment=makeSegment({ix:previous.ix,is:previous.standardFlux/ls,filter:previous.filter});
 }
 return {at,configure};
}
