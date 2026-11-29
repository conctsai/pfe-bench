import {G} from './geometry.js';
export const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
export const quantize = (x,q) => Number((Math.round(x/q)*q).toFixed(8));

// Fraction of a circular aperture exposed by a straight sliding shutter.
// gate is blade travel / diameter; 0 is shut and 1 is fully clear.
export function apertureFraction(gate) {
 const u=1-2*clamp(gate,0,1);
 return (Math.acos(u)-u*Math.sqrt(Math.max(0,1-u*u)))/Math.PI;
}

// Exact constant-section drainage over dt. h is above the hole centre in m.
// Quasi-steady Torricelli law; intended metrology range h >= 50 mm.
export function drainStep(h,dt,areaM2,holeM2,cd,gate=1) {
 const start=Math.max(0,h),fraction=apertureFraction(gate);
 if(dt===0||fraction===0||start===0)return {headM:start,volumeM3:0};
 const k=cd*holeM2*fraction*Math.sqrt(2*G.g)/areaM2;
 const next=Math.min(start,Math.max(0,Math.sqrt(start)-k*dt/2)**2);
 return {headM:next,volumeM3:areaM2*(start-next)};
}
export function dischargeM3s(h,holeM2,cd,gate=1) {
 return cd*holeM2*apertureFraction(gate)*Math.sqrt(2*G.g*Math.max(0,h));
}

// Ballistic horizontal jet. Cv determines range, whereas Cd determines flow.
// The contracted radius is fixed by continuity, including acceleration in air.
export function jetAtDrop(h,holeM2,cd,cv,gate,dropM) {
 const vx=cv*Math.sqrt(2*G.g*Math.max(0,h));
 const flightS=Math.sqrt(2*Math.max(0,dropM)/G.g);
 const vz=G.g*flightS, speed=Math.hypot(vx,vz);
 const flowM3s=dischargeM3s(h,holeM2,cd,gate);
 const radiusM=speed>0?Math.sqrt(flowM3s/(Math.PI*speed)):0;
 return {vx,flightS,rangeM:vx*flightS,flowM3s,radiusM,
  halfWidthM:vz>0?radiusM*speed/vz:radiusM};
}
const diskCDF = u => {
 u=clamp(u,-1,1);
 return (u*Math.sqrt(Math.max(0,1-u*u))+Math.asin(u)+Math.PI/2)/Math.PI;
};
// Exact strip/elliptic-jet overlap. The fixed transverse alignment is centred.
export function collection(jet,carriageMm,widthMm,depthMm) {
 const dx=jet.rangeM*1000-carriageMm;
 const rx=jet.halfWidthM*1000, ry=jet.radiusM*1000;
 const clearanceMm=Math.min(widthMm/2-Math.abs(dx)-rx,depthMm/2-ry);
 const fraction=rx>0
  ? diskCDF((widthMm/2-dx)/rx)-diskCDF((-widthMm/2-dx)/rx)
  : Number(Math.abs(dx)<=widthMm/2);
 return {fraction:clamp(fraction,0,1),clearanceMm,landingMm:jet.rangeM*1000};
}

// Endpoint-averaged sqrt(h) is exact during unpumped full-open drainage.
// Mass is collected AFTER the last airborne water has arrived.
export function coefficientFromReadings({startMm,endMm,massG,timeS,holeMm,rho=G.rho,g=G.g}) {
 const a=Math.PI*(holeMm/2000)**2;
 const rootMean=(Math.sqrt(startMm/1000)+Math.sqrt(endMm/1000))/2;
 return (massG/1000)/(rho*a*Math.sqrt(2*g)*rootMean*timeS);
}
