import {E} from './efflux-geometry.js';
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const q=(x,step)=>Number((Math.round(x/step)*step).toPrecision(14));

// Exact volumes of cylindrical/frustum sections. Profiles are [height, bore radius].
export function profileVolumeML(profile,z=profile.at(-1)[0]) {
 let v=0;
 for(let i=1;i<profile.length;i++) {
  const [a,r]=profile[i-1],[b,s]=profile[i];
  if(b===a||z<=a)continue;
  const h=Math.min(z,b)-a, end=r+(s-r)*h/(b-a);
  v+=Math.PI*h*(r*r+r*end+end*end)/3;
 }
 return v/1000;
}
export function profileLevelMM(profile,volumeML) {
 let v=Math.max(0,volumeML)*1000;
 for(let i=1;i<profile.length;i++) {
  const [a,r]=profile[i-1],[b,s]=profile[i],h=b-a;
  if(!h)continue;
  const capacity=Math.PI*h*(r*r+r*s+s*s)/3;
  if(v<=capacity+1e-10) {
   const slope=(s-r)/h;
   return a+(Math.abs(slope)<1e-12?v/(Math.PI*r*r)
    :(Math.cbrt(r**3+3*slope*v/Math.PI)-r)/slope);
  }
  v-=capacity;
 }
 return profile.at(-1)[0];
}
export function profileRadiusMM(profile,z) {
 for(let i=1;i<profile.length;i++) {
  const [a,r]=profile[i-1],[b,s]=profile[i];
  if(b>a&&z<=b)return r+(s-r)*clamp((z-a)/(b-a),0,1);
 }
 return profile.at(-1)[1];
}
export const BASE_ML=Math.PI*E.uBend.radiusMM**2*E.uBend.lengthMM/1000;
export const UPPER_A_ML=profileVolumeML(E.upperProfile,E.marks.upperMM);
export const UPPER_B_ML=profileVolumeML(E.upperProfile,E.marks.lowerMM);
export const DRAW_ML=profileVolumeML(E.upperProfile,E.marks.drawMM);
export const MARKED_ML=UPPER_A_ML-UPPER_B_ML;

export function capillaryFlowM3S(headM,densityKgM3,viscosityPaS) {
 return Math.PI*(E.capillary.radiusMM/1000)**4*densityKgM3*E.g*headM
  /(8*viscosityPaS*E.capillary.lengthM);
}
// Positive Q goes from the measuring limb to the receiving limb.
// The short wide U bend contributes its (small) series hydraulic resistance.
// During dry loading only the wetted portion of the capillary contributes.
export function flowMLPerS(upperML,receiverML,densityKgM3,viscosityPaS,suctionPa=0) {
 const zu=profileLevelMM(E.upperProfile,upperML),zr=profileLevelMM(E.receiverProfile,receiverML);
 const r=E.capillary.radiusMM/1000;
 const wetLength=clamp((zu-E.capillary.bottomMM)/1000,0,E.capillary.lengthM);
 const equivalentBend=E.uBend.lengthMM/1000*(E.capillary.radiusMM/E.uBend.radiusMM)**4;
 const dp=densityKgM3*E.g*(zu-zr)/1000-suctionPa;
 return Math.PI*r**4*dp/(8*viscosityPaS*(wetLength+equivalentBend))*1e6;
}

// Implicit midpoint integration is stable even while the initially dry, short
// wetted capillary fills. Monotone hydrostatic relaxation cannot overshoot its
// equilibrium. Only prep suction and vessel stops can do work on the liquid.
export function hydraulicStep(upperML,mobileML,seconds,rho,mu,suctionPa=0,maxUpperML=Infinity) {
 if(!seconds||!mobileML)return upperML;
 const top=Math.min(mobileML,profileVolumeML(E.upperProfile),maxUpperML);
 const bottom=Math.max(0,mobileML-profileVolumeML(E.receiverProfile));
 const flow=u=>flowMLPerS(u,mobileML-u,rho,mu,suctionPa);
 const residual=u=>u-upperML+seconds*flow((u+upperML)/2);
 let lo=bottom,hi=top;
 if(residual(lo)>=0)return lo;
 if(residual(hi)<=0)return hi;
 for(let i=0;i<36;i++){const mid=(lo+hi)/2;if(residual(mid)>0)hi=mid;else lo=mid;}
 let next=(lo+hi)/2;
 const before=flow(upperML),after=flow(next);
 if(before*after<0) {
  lo=Math.min(upperML,next);hi=Math.max(upperML,next);
  for(let i=0;i<36;i++){const mid=(lo+hi)/2;if(flow(mid)>0)hi=mid;else lo=mid;}
  next=(lo+hi)/2;
 }
 return clamp(next,bottom,top);
}

export function thermalStep(bathC,liquidC,setC,seconds) {
 const eb=Math.exp(-seconds/E.bath.tauS),el=Math.exp(-seconds/E.bath.liquidTauS);
 return {bathC:setC+(bathC-setC)*eb,
  liquidC:setC+(liquidC-setC)*el+(bathC-setC)*E.bath.tauS/(E.bath.tauS-E.bath.liquidTauS)*(eb-el)};
}

// The independent liquid-in-glass transfer is the engraved 0.2 °C scale.
// Out of scale is not silently rounded/clamped into a fictitious 18 or 26 °C.
export function glassReading(trueBathC) {
 return {temperatureC:trueBathC<18||trueBathC>26?null:q(trueBathC,.2),
  offScale:trueBathC<18?'below':trueBathC>26?'above':null};
}

// A mirror of printed LCDs and lamps, NOT of the specimen parameters.
export function effluxReading(s) {
 const bath=s.bathIndicationC??s.bathC,liquid=s.liquidIndicationC??s.liquidC;
 return {fluid:s.fluid,mode:s.mode,gate:s.gate,
  bathC:q(bath,E.bath.resolutionC),liquidC:q(liquid,E.bath.resolutionC),
  bathSetC:q(s.bathSetC,.1),vacuumKPa:q(s.vacuumPa/1000,.1),
  stable:Math.abs(bath-s.bathSetC)<.03&&Math.abs(liquid-bath)<.03,
  at20:Math.abs(liquid-E.temperatureC)<.05&&Math.abs(bath-E.temperatureC)<.05,
  elapsedS:q(s.elapsedS,E.timerResolutionS),temperatureOK:s.temperatureOK,
  massG:q(s.balanceMassG,E.density.resolutionG),
  cellFull:s.densityCellML>=E.density.volumeML-1e-8,
  charged:s.chargeML>=E.chargeML-1e-8};
}
