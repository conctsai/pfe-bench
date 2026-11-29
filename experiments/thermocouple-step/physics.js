import {emf,immersion} from '../thermocouple/physics.js';

const LEAD=.000006;
const DT=.005;
export function junction(s,probe,wet){
 const r=probe.radius/1000,area=4*Math.PI*r*r;
 const total=s.thermalScale*7900*440*4*Math.PI*r**3/3;
 return {total,core:total*.35,shell:total*.65,internal:s.shellCoupling,
  liquid:s.liquidH*area*wet.fraction,air:12*area*(1-wet.fraction),bath:wet.temperature};
}

function integrator(s,hot,cold){
 const sheathed=s.instrument.probe==='sheathed';
 const analog=s.instrument.meter==='analog';
 const ambient=s.ambient,base=s.voltageOffset+s.zeroAdjust;
 function node(q,T,S){
  if(!sheathed){
   const derivative=(q.liquid*(q.bath-T)+(q.air+LEAD)*(ambient-T))/q.total;
   return [derivative,derivative];
  }
  const transfer=q.internal*(S-T);
  return [(transfer+LEAD*(ambient-T))/q.core,
   (q.liquid*(q.bath-S)+q.air*(ambient-S)-transfer)/q.shell];
 }
 function rate([T,S,C,F,V,Vdot]){
  const target=s.power?emf(s,T)-emf(s,C)+base:s.zeroAdjust;
  return [...node(hot,T,S),...node(cold,C,F),
   analog?Vdot:(target-V)/.16,analog?70*(target-V)-15*Vdot:0];
 }
 const add=(a,b,t)=>a.map((x,i)=>x+t*b[i]);
 return (y,dt)=>{
  const a=rate(y),b=rate(add(y,a,dt/2)),c=rate(add(y,b,dt/2)),d=rate(add(y,c,dt));
  return y.map((x,i)=>x+dt*(a[i]+2*b[i]+2*c[i]+d[i])/6);
 };
}

export function advanceStep(s,seconds){
 const hot=s.probes.hot,cold=s.probes.cold;
 const step=integrator(s,junction(s,hot,immersion(s,hot)),junction(s,cold,immersion(s,cold)));
 let y=[hot.temperature,hot.shellTemperature,cold.temperature,cold.shellTemperature,s.indication,s.needleVelocity];
 const count=Math.ceil(seconds/DT),dt=seconds/count;
 for(let i=0;i<count;i++)y=step(y,dt);
 [hot.temperature,hot.shellTemperature,cold.temperature,cold.shellTemperature,s.indication,s.needleVelocity]=y;
 s.time+=seconds;
 if(s.running)s.clock+=seconds;
}

export function stepTargets(s){
 const a=s.ambient,hotBath=s.baths.find(b=>b.id==='H');
 const h=junction(s,s.probes.hot,{fraction:1,temperature:hotBath.temperature});
 const c=junction(s,s.probes.cold,{fraction:1,temperature:a});
 const base=s.voltageOffset;
 const effective=1/(1+LEAD/h.liquid+(s.instrument.probe==='sheathed'?LEAD/h.internal:0));
 const equilibrium=a+(h.bath-a)*effective;
 const final=emf(s,equilibrium)-emf(s,a)+base;
 const levels=[.5,.9].map(f=>base+f*(final-base));
 const step=integrator({...s,zeroAdjust:0,power:true},h,c);
 let y=[a,a,a,a,base,0],t=0;
 const times=[];
 while(times.length<2&&t<120){
  const next=step(y,DT);
  if(next[4]>=levels[times.length]){
   const f=(levels[times.length]-y[4])/(next[4]-y[4]);
   times.push(t+DT*f);
  }
  y=next;t+=DT;
 }
 if(times.length!==2)throw Error('Step equilibrium was not reached');
 return {t50:times[0],t90:times[1]};
}

export function stopwatch(s){
 return s.instrument.timer==='analog'?Math.round(s.clock*5)/5:Math.floor((s.clock+1e-7)*100)/100;
}

export function stepReadout(s){
 const q=s.instrument.meter==='digital'?.001:.005;
 const v=s.instrument.meter==='digital'?s.indication:Math.min(5,Math.max(0,s.indication));
 return {voltage:Math.round(v/q)*q,clock:stopwatch(s)};
}

export function inferStepTimes(samples){
 const first=samples[0].voltage,end=samples.at(-1).voltage,span=end-first;
 if(!(span>.5))throw Error('No measurable voltage step');
 const result=[.5,.9].map(f=>{
  const threshold=first+f*span;
  const i=samples.findIndex(row=>row.voltage>=threshold);
  if(i<1)throw Error('Incomplete voltage step');
  const a=samples[i-1],b=samples[i];
  return a.clock+(threshold-a.voltage)*(b.clock-a.clock)/(b.voltage-a.voltage);
 });
 return {t50:result[0],t90:result[1],first,end};
}
