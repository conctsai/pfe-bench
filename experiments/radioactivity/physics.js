import {THREE} from '../shared/stage.js';
import {G,plateParts} from './geometry.js';
const cache=new WeakMap(),PI=Math.PI;
export function uniform(s){let x=s.eventRng>>>0;x^=x<<13;x^=x>>>17;x^=x<<5;s.eventRng=x>>>0;return (s.eventRng+.5)/4294967296;}
export function exponential(s){return -Math.log(uniform(s));}
export function quaternion(p){return new THREE.Quaternion().setFromEuler(new THREE.Euler((p.pitch??0)*PI/180,(p.yaw??0)*PI/180,(p.roll??0)*PI/180));}
export function obb(center,size,q=new THREE.Quaternion()){return {center,size,inv:q.clone().invert()};}
// Length inside a finite oriented box, on the actual source-detector segment.
export function rayBoxLength(a,b,box){const o=new THREE.Vector3(...a).sub(new THREE.Vector3(...box.center)).applyQuaternion(box.inv),d=new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).applyQuaternion(box.inv);let lo=0,hi=1;
 for(const [k,i]of [['x',0],['y',1],['z',2]]){const h=box.size[i]/2;if(Math.abs(d[k])<1e-12){if(Math.abs(o[k])>h)return 0;continue;}let t0=(-h-o[k])/d[k],t1=(h-o[k])/d[k];if(t0>t1)[t0,t1]=[t1,t0];lo=Math.max(lo,t0);hi=Math.min(hi,t1);if(hi<=lo)return 0;}return (hi-lo)*d.length();}
export function leafPose(s){const q=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-s.shutter*PI/180),pivot=[s.source.x+40,-30,120];return {q,pivot,center:new THREE.Vector3(...G.leafCenter).applyQuaternion(q).add(new THREE.Vector3(...pivot)).toArray()};}
export function plateSolids(p,mu){const q=quaternion(p.pose),position=new THREE.Vector3(p.pose.x,p.pose.y,p.pose.z);return plateParts(p.thickness).map(part=>({box:obb(new THREE.Vector3(...part.pos).applyQuaternion(q).add(position).toArray(),part.size,q),mu:part.tag==='sample'?mu:5000}));}
export function diskSolidAngle(distance,radius){return 2*PI*(1-distance/Math.sqrt(distance*distance+radius*radius));}
export function transport(s,nr=12,nt=64){
 const key=JSON.stringify([s.source,s.detector,s.shutter,s.mu,Object.values(s.plates).map(p=>[p.thickness,p.pose]),nr,nt]),old=cache.get(s);if(old?.key===key)return old.value;
 const a=[s.source.x,0,120],center=[s.detector.x,s.detector.y,s.detector.z],leaf=leafPose(s),solids=[{box:obb(leaf.center,G.leafSize,leaf.q),mu:5000},...Object.values(s.plates).flatMap(p=>plateSolids(p,s.mu))],rays=[];let omega=0,passed=0;
 const weight=PI*G.windowR*G.windowR/(nr*nt);
 for(let j=0;j<nr;j++)for(let k=0;k<nt;k++){const r=G.windowR*Math.sqrt((j+.5)/nr),angle=2*PI*(k+.5)/nt,b=[center[0],center[1]+r*Math.cos(angle),center[2]+r*Math.sin(angle)],dx=b[0]-a[0],dy=b[1],dz=b[2]-120,d=Math.hypot(dx,dy,dz),w=dx>0?weight*dx/(d*d*d):0;
  // The limiting front edge of the actual 6 mm radius bore is 27 mm out.
  const entrance=dx>0?[(b[1]-a[1])*(dx-4)/dx-center[1],a[2]+(b[2]-a[2])*(dx-4)/dx-center[2]]:[Infinity,Infinity];
  let transmission=dx>0&&Math.hypot(dy*27/dx,dz*27/dx)<=6&&Math.hypot(...entrance)<=G.windowR?1:0;if(transmission)for(const o of solids){const length=rayBoxLength(a,b,o.box);if(length)transmission*=Math.exp(-o.mu*length/1000);}
  omega+=w;passed+=w*transmission;rays.push({weight:w,cumulative:omega,transmission});
 }
 const value={solidAngle:omega,transmission:omega>0?passed/omega:0,rays,sourceCandidateRate:s.sourceActivity*s.intrinsicEfficiency*omega/(4*PI)};cache.set(s,{key,value});return value;
}
export function efficiency(s){if(!s.power)return 0;return Math.min(1,.94*(1/(1+Math.exp(-(s.voltage-s.threshold)/s.transitionWidth)))*(1+s.plateauSlope*(s.voltage-550)));}
export function darkRate(s){return s.power?.05+Math.max(0,s.voltage-700)**2*.003:0;}
export function selectRay(t,u){const x=u*t.solidAngle;let lo=0,hi=t.rays.length-1;while(lo<hi){const mid=(lo+hi)>>1;if(t.rays[mid].cumulative<x)lo=mid+1;else hi=mid;}return t.rays[lo];}
// Integrated-hazard clock and absolute detector recovery time persist across
// every wait/start/stop/reset. Equal control histories give equal event streams.
export function advancePhotons(s,seconds){const t=transport(s),eta=efficiency(s),source=t.sourceCandidateRate,bg=s.backgroundRate,dark=darkRate(s),rate=source+bg+dark,end=s.time+seconds;let time=s.time;
 if(rate>0)for(;;){const remaining=rate*(end-time);if(s.eventHazard>remaining){s.eventHazard-=remaining;break;}time+=s.eventHazard/rate;const type=uniform(s)*rate;let pulse=false;s.statistics.candidates++;
   if(type<source){const ray=selectRay(t,uniform(s));pulse=uniform(s)<ray.transmission*eta;s.statistics.sourceCandidates++;}
   else if(type<source+bg){pulse=uniform(s)<eta;s.statistics.backgroundCandidates++;}else pulse=true;
   if(pulse){s.statistics.ionizations++;if(time>=s.deadUntil){s.deadUntil=time+s.deadTime;s.lastAccepted=time;s.statistics.detected++;if(s.running)s.count++;}else s.statistics.deadRejected++;}
   s.eventHazard=exponential(s);
  }
 s.time=end;if(s.running)s.elapsed+=seconds;
}
export function nativeCount(s){return s.instrument.counter==='mechanical'?(Math.floor(s.count/100)%1000000)*100:s.count%100000000;}
export function nativeTime(s){const resolution=s.instrument.timer==='analog'?.1:.01,t=s.instrument.timer==='analog'?s.elapsed%3600:s.elapsed%1000000;return Math.round(t/resolution)*resolution;}
export function correctedRate(N,t,tau){if(!(t>0)||N*tau>=t)throw Error('Invalid counting interval');return N/(t-N*tau);}
export function estimateMu(background,blank,samples,tau){const b=correctedRate(background.N,background.t,tau),r0=correctedRate(blank.N,blank.t,tau)-b;if(!(r0>0))throw Error('No source signal');let numerator=0,denominator=0;const values=[];
 for(const row of samples){const r=correctedRate(row.N,row.t,tau)-b;if(!(r>0))throw Error('No transmitted signal');const length=row.thickness/1000,y=-Math.log(r/r0),variance=1/Math.max(row.N,1)+1/Math.max(blank.N,1)+background.N/background.t**2*(1/r**2+1/r0**2),weight=1/variance;numerator+=weight*length*y;denominator+=weight*length*length;values.push({rate:r,attenuation:y,weight});}
 return {mu:numerator/denominator,background:b,blank:r0,samples:values};}
