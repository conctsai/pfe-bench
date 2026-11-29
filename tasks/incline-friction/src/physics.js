import {G,bounds,layout,radians} from './geometry.js';
import {crossing} from './viscous-motion.js';
export const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
export const quantize=(x,q)=>Math.round(x/q)*q;

// Downhill is positive. Returned acceleration is mm/s²; coefficients have no units.
export function acceleration(angleDeg,v,mu_s,mu_k) {
 const a=radians(angleDeg),gravity=G.g*1000*Math.sin(a),normal=G.g*1000*Math.cos(a);
 if(Math.abs(v)<1e-9) {
  if(Math.abs(gravity)<=mu_s*normal+1e-9)return 0;
  return gravity-Math.sign(gravity)*mu_k*normal;
 }
 return gravity-Math.sign(v)*mu_k*normal;
}

export function timeAt(s,v,a,target,limit) {
 const d=target-s;
 let roots=[];
 if(Math.abs(a)<1e-10) {if(Math.abs(v)>1e-10)roots=[d/v];}
 else {
  const disc=v*v+2*a*d;
  if(disc>=-1e-6) {
   const q=Math.sqrt(Math.max(0,disc));
   roots=[(-v+q)/a,(-v-q)/a];
  }
 }
 const positive=roots.filter(t=>t>1e-10&&t<=limit+1e-9);
 return positive.length?Math.min(...positive):null;
}

// Exact constant-force segments, split at v=0 and absorbing physical end stops.
export function motion(body,seconds,variant,contact) {
 const b=bounds(variant),segments=[];
 let s=clamp(body.sMm,b.min,b.max),v=body.vMmS,t=0;
 if(body.held)return {sMm:s,vMmS:0,segments};
 for(let n=0;n<12&&t<seconds-1e-11;n++) {
  if((s<=b.min+1e-8&&v<0)||(s>=b.max-1e-8&&v>0))v=0;
  const a=acceleration(body.angleDeg,v,contact.mu_s,contact.mu_k);
  if(Math.abs(v)<1e-9&&((s<=b.min+1e-8&&a<=0)||(s>=b.max-1e-8&&a>=0)||a===0))break;
  let dt=seconds-t,event='time';
  if(v*a<0) {
   const stop=-v/a;
   if(stop<=dt){dt=stop;event='rest';}
  }
  const dir=Math.sign(v)||Math.sign(a),end=dir>0?b.max:b.min;
  const wall=timeAt(s,v,a,end,dt);
  if(wall!==null&&wall<=dt){dt=wall;event='wall';}
  const next=s+v*dt+.5*a*dt*dt;
  segments.push({t0:t,dt,s0:s,s1:next,v0:v,a});
  s=event==='wall'?end:clamp(next,b.min,b.max);
  v=event==='time'?v+a*dt:0;
  t+=dt;
  if(event==='time')break;
 }
 return {sMm:s,vMmS:v,segments};
}

export function newTimer() {
 return {entries:[null,null],pulses:[null,null],fronts:[null,null],
  directions:[null,null],interval:null,armed:true,status:'READY'};
}
export function clearTimer(timer) {Object.assign(timer,newTimer());}
export function holdTimer(timer) {
 timer.entries=[null,null];timer.armed=false;timer.status='HOLD';
}

// Actual front/back flag crossings. All stored times are common-clock ticks;
// no ideal speed, acceleration or release position is supplied to the timer.
export function sense(timer,segments,variant,startTime) {
 if(!timer.armed)return;
 const events=[];
 for(const seg of segments) {
  const dir=Math.sign(seg.s1-seg.s0);
  for(const [i,g] of layout(variant).gates.entries())for(const edge of [-1,1]) {
   const boundary=g+edge*G.flagWidth/2;
   const dt=seg.beta?crossing(seg,boundary):timeAt(seg.s0,seg.v0,seg.a,boundary,seg.dt);
   if(dt!==null)events.push({i,edge,dir,t:startTime+seg.t0+dt});
  }
 }
 events.sort((a,b)=>a.t-b.t);
 for(const e of events) {
  const ticks=Math.round(e.t/G.timeQuantum),enter=e.edge===-e.dir;
  if(enter) {
   timer.entries[e.i]={ticks,dir:e.dir};
   if(e.dir===1&&timer.fronts[e.i]===null)timer.fronts[e.i]=ticks;
   timer.status=e.dir===1?'RUN':'REVERSE';
   if(e.i===1&&e.dir===1&&timer.fronts[0]!==null)
    timer.interval=ticks-timer.fronts[0];
  } else {
   const entry=timer.entries[e.i];
   if(entry&&entry.dir===e.dir&&timer.pulses[e.i]===null) {
    timer.pulses[e.i]=ticks-entry.ticks;timer.directions[e.i]=e.dir;
   }
   timer.entries[e.i]=null;
  }
 }
 if(timer.pulses.every(x=>x!==null)&&timer.interval!==null
   &&timer.directions.every(d=>d===1)) {timer.status='DONE';timer.armed=false;}
}
export function timerReading(timer) {
 const ms=ticks=>ticks===null?null:Number((ticks*G.timeQuantum*1000).toFixed(1));
 return {tau1Ms:ms(timer.pulses[0]),tau2Ms:ms(timer.pulses[1]),
  frontMs:ms(timer.interval),status:timer.status};
}
