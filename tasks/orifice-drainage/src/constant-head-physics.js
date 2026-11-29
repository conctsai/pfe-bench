import {CH,chHoleArea} from './constant-head-geometry.js';
import {apertureFraction} from './physics.js';

// Free, ventilated rectangular overflow: not a clamp on h. The operating
// level lies ABOVE the real crest, and depends on feed and discharge.
export function overflowM3s(headM) {
 return (2/3)*CH.weirCd*(CH.weirWidthMm/1000)*Math.sqrt(2*CH.g)
  *Math.max(0,headM-CH.crestMm/1000)**1.5;
}
export function headRates(headM,feedM3s,cd,gate=1) {
 const discharge=cd*chHoleArea()*apertureFraction(gate)*Math.sqrt(2*CH.g*Math.max(0,headM));
 const overflow=overflowM3s(headM);
 return {discharge,overflow,dhdt:(feedM3s-discharge-overflow)/CH.areaM2};
}
// RK4 integrates both physical outlet volumes. An availability limiter only
// acts at the dry boundary; it cannot create water or pin a regulated head.
// The world uses dt <= 0.01 s (much shorter than the weir relaxation time).
export function headStep(headM,dt,feedM3s,cd,gate=1) {
 const rate=h=>headRates(Math.max(0,h),feedM3s,cd,gate);
 const a=rate(headM),b=rate(headM+dt*a.dhdt/2),c=rate(headM+dt*b.dhdt/2),d=rate(headM+dt*c.dhdt);
 let outflowM3=dt*(a.discharge+2*b.discharge+2*c.discharge+d.discharge)/6;
 let overflowM3=dt*(a.overflow+2*b.overflow+2*c.overflow+d.overflow)/6;
 const available=Math.max(0,headM)*CH.areaM2+feedM3s*dt,total=outflowM3+overflowM3;
 if(total>available){outflowM3*=available/total;overflowM3*=available/total;}
 return {headM:Math.max(0,(available-outflowM3-overflowM3)/CH.areaM2),outflowM3,overflowM3,feedM3:feedM3s*dt};
}

// Intersect the ballistic centreline with the real converging capture walls.
// Captured rim-edge fractions contact at the lip; the open throat is the final
// constraint for a nearly central ray. Wet wall transit follows this impact.
export function funnelContactS(vx) {
 const C=CH.capture,fall=z=>Math.sqrt(2*(CH.nozzle[2]-z)/1000/CH.g);
 let lo=fall(C.rimZ),hi=fall(C.throatZ);
 const gap=t=>{
  const dx=Math.abs(CH.nozzle[0]+vx*t*1000-C.center[0]);
  const wallZ=C.throatZ+Math.max(0,(dx-10)/(C.width/2-10))*(C.rimZ-C.throatZ);
  return CH.nozzle[2]-.5*CH.g*t*t*1000-wallZ;
 };
 if(gap(lo)<=0)return lo;
 if(gap(hi)>=0)return hi;
 for(let i=0;i<40;i++){const mid=(lo+hi)/2;if(gap(mid)>0)lo=mid;else hi=mid;}
 return (lo+hi)/2;
}

// First contact for a missed jet: sloping fixed waste apron or the bench.
// No water from this route is supported by the load cell.
export function missedContactS(vx) {
 const W=CH.waste;
 const drop=(CH.nozzle[2]-W.rightZ-W.slope*(CH.nozzle[0]-W.rightX))/1000;
 const v=W.slope*vx,t=2*drop/(Math.sqrt(v*v+2*CH.g*drop)+v);
 const x=CH.nozzle[0]+vx*t*1000;
 return x>=W.leftX&&x<=W.rightX?t:Math.sqrt(2*CH.nozzle[2]/1000/CH.g);
}

export function collectorFall(catchM3,flowM3s) {
 const R=CH.receiver,level=R.floorZ+catchM3/(R.width*R.depth*1e-9);
 const drop=Math.max(0,(R.spoutZ-level)/1000);
 const exitMS=flowM3s/(Math.PI*(R.spoutMm/2000)**2);
 const impactMS=Math.sqrt(exitMS*exitMS+2*CH.g*drop);
 // Stable positive root of drop = v0*t + g*t²/2.
 const flightS=drop>0?2*drop/(impactMS+exitMS):0;
 return {flightS,exitMS,impactMS,flowM3s};
}

// A parcel describes a finite interval, not a point sample. Splitting at real
// control times makes the diverter's timed mass independent of dt phase.
// emit/arrival intervals retain all airborne and funnel water in the ledger.
export function arrive(queue,endS,receive) {
 const pending=[];
 for(const p of queue) {
  const until=Math.min(endS,p.endS);
  if(until>p.startS) {
   const fraction=Math.min(1,(until-p.startS)/(p.endS-p.startS));
   const volumeM3=p.volumeM3*fraction;
   receive({...p,endS:until,volumeM3});
   if(fraction<1)pending.push({...p,startS:until,volumeM3:p.volumeM3-volumeM3});
  } else pending.push(p);
 }
 return pending;
}
