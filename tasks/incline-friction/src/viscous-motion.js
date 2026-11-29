import {G,bounds} from './geometry.js';
import {acceleration,motion} from './physics.js';
// Exact solution of m vdot = mg sin(theta) - mu mg cos(theta) - b v.
// Spatial and velocity units are mm and mm/s; beta=b/m in 1/s.
export function trajectory(s,v,a,beta,t){
 if(beta===0)return {s:s+v*t+.5*a*t*t,v:v+a*t};
 const q=-Math.expm1(-beta*t),terminal=a/beta;
 return {s:s+terminal*t+(v-terminal)*q/beta,v:terminal+(v-terminal)*(1-q)};
}
export function crossing(seg,target,limit=seg.dt){
 if((target-seg.s0)*(target-trajectory(seg.s0,seg.v0,seg.a,seg.beta,limit).s)>0)return null;
 if(Math.abs(target-seg.s0)<1e-9)return null;
 let lo=0,hi=limit,positive=seg.s1>seg.s0;
 for(let i=0;i<55;i++){const t=(lo+hi)/2,x=trajectory(seg.s0,seg.v0,seg.a,seg.beta,t).s;if((x<target)===positive)lo=t;else hi=t;}
 return (lo+hi)/2;
}
export function viscousMotion(body,seconds,variant,contact,beta){
 if(!beta)return motion(body,seconds,variant,contact);
 const limits=bounds(variant),segments=[];let s=body.sMm,v=body.vMmS,t=0;
 if(body.held)return {sMm:s,vMmS:0,segments};
 for(let n=0;n<12&&t<seconds-1e-10;n++){
  if((s<=limits.min+1e-8&&v<0)||(s>=limits.max-1e-8&&v>0))v=0;
  const a=acceleration(body.angleDeg,v,contact.mu_s,contact.mu_k);
  if(Math.abs(v)<1e-9&&(a===0||(s>=limits.max-1e-8&&a>=0)||(s<=limits.min+1e-8&&a<=0)))break;
  let dt=seconds-t,event='time';
  if(v*a<0){const terminal=a/beta,ratio=-terminal/(v-terminal);if(ratio>0&&ratio<1){const stop=-Math.log(ratio)/beta;if(stop<dt){dt=stop;event='rest';}}}
  const next=trajectory(s,v,a,beta,dt),segment={t0:t,dt,s0:s,s1:next.s,v0:v,a,beta};
  const end=(Math.sign(v)||Math.sign(a))>0?limits.max:limits.min,wall=crossing(segment,end);
  if(wall!==null&&wall<=dt){dt=wall;segment.dt=dt;segment.s1=end;event='wall';}
  segments.push(segment);const final=trajectory(s,v,a,beta,dt);
  s=event==='wall'?end:Math.max(limits.min,Math.min(limits.max,final.s));v=event==='time'?final.v:0;t+=dt;
  if(event==='time')break;
 }
 return {sMm:s,vMmS:v,segments};
}
