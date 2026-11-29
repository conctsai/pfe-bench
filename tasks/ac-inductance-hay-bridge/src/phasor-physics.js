import {P} from './phasor-geometry.js';

export const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export const z=(re=0,im=0)=>({re,im});
export const add=(a,b)=>z(a.re+b.re,a.im+b.im);
export const sub=(a,b)=>z(a.re-b.re,a.im-b.im);
export const mul=(a,b)=>z(a.re*b.re-a.im*b.im,a.re*b.im+a.im*b.re);
export const scale=(a,k)=>z(a.re*k,a.im*k);
export function div(a,b) {
 const d=b.re*b.re+b.im*b.im;
 if(!(d>0))throw Error('Zero complex denominator');
 return z((a.re*b.re+a.im*b.im)/d,(a.im*b.re-a.re*b.im)/d);
}
export const parallel=(a,b)=>a*b/(a+b);
export const round=(v,step)=>Number((Math.round(v/step)*step).toFixed(9))||0;
export const quantize=(v,lo,hi,step)=>clamp(lo+round(clamp(v,lo,hi)-lo,step),lo,hi);
const omega=f=>2*Math.PI*f;
const sine=(v,phase)=>Math.SQRT2*(v.re*Math.sin(phase)+v.im*Math.cos(phase));

export function channelResponse(f,ch) {
 const w=omega(f), delay=w*P.delayS[ch];
 return mul(div(z(P.gain[ch]),z(1,f/P.bandwidthHz[ch])),z(Math.cos(delay),-Math.sin(delay)));
}

// The SOURCE rating is open-circuit RMS, NOT channel 1. Both scope shields are G.
// E--50 ohm--A--(R,L)--B--Rref--G; Rin1 is A-G, Rin2 is B-G.
// At audio frequencies the compensated scope inputs use their resistive equivalent.
// Their neglected <=15 pF changes Z by <0.03 ohm at the 800 Hz measurement.
export function phasors({L,R,frequencyHz,amplitudeV,output=true}) {
 const w=omega(frequencyHz), source=z(output?amplitudeV:0);
 const rb=parallel(P.referenceOhm,P.inputOhm[1]);
 const ra=parallel(P.sourceOhm,P.inputOhm[0]);
 const alpha=P.inputOhm[0]/(P.sourceOhm+P.inputOhm[0]);
 const impedance=z(R,w*L*.001);
 const current=div(scale(source,alpha),add(impedance,z(ra+rb)));
 const a=sub(scale(source,alpha),scale(current,ra)), b=scale(current,rb);
 return {source,a,b,current,impedance,sourceCurrent:scale(sub(source,a),1/P.sourceOhm),
  channel:[mul(a,channelResponse(frequencyHz,0)),mul(b,channelResponse(frequencyHz,1))]};
}

// Exact time solution of L di/dt = alpha E(t) - (R + Ra + Rb)i,
// followed by two actual single-pole vertical amplifiers. Configuration changes
// preserve current, filter voltages and DDS phase. No frame-rate clock or fitted
// specimen values are used to generate a record. Delays are applied at sampling.
export function createCircuit(LmH,R,initial) {
 if(!(LmH>0&&R>=0))throw Error('Expected a passive series coil');
 const ra=parallel(P.sourceOhm,P.inputOhm[0]);
 const rb=parallel(P.referenceOhm,P.inputOhm[1]);
 const alpha=P.inputOhm[0]/(P.sourceOhm+P.inputOhm[0]);
 const decay=(R+ra+rb)/(LmH*.001), segments=[];
 function phaseAt(s,t) {
  return (s.phase+omega(s.frequencyHz)*((t-s.t)%(1/s.frequencyHz)))%(2*Math.PI);
 }
 function make(t,settings,phase,current,channels) {
  const p=phasors({L:LmH,R,...settings});
  const c=current-sine(p.current,phase);
  const k=[-ra*c,rb*c], nodes=[p.a,p.b];
  const filters=nodes.map((v,ch)=>{
   const b=omega(P.bandwidthHz[ch]);
   const steady=div(scale(v,P.gain[ch]),z(1,settings.frequencyHz/P.bandwidthHz[ch]));
   const slow=P.gain[ch]*k[ch]*b/(b-decay);
   return {b,steady,slow,fast:channels[ch]-sine(steady,phase)-slow};
  });
  return {t,...settings,phase,p,c,filters};
 }
 segments.push(make(0,initial,0,0,[0,0]));
 function segmentAt(t) {
  let lo=0,hi=segments.length-1;
  while(lo<hi) {
   const mid=Math.ceil((lo+hi)/2);
   if(segments[mid].t<=t)lo=mid;else hi=mid-1;
  }
  return segments[lo];
 }
 function physicalAt(t) {
  if(t<0)return {source:0,current:0,a:0,b:0,channels:[0,0],phase:0};
  const s=segmentAt(t), dt=t-s.t, phase=phaseAt(s,t), e=Math.exp(-decay*dt);
  const current=sine(s.p.current,phase)+s.c*e;
  const source=s.output?Math.SQRT2*s.amplitudeV*Math.sin(phase):0;
  return {source,current,a:alpha*source-ra*current,b:rb*current,phase,
   channels:s.filters.map(q=>sine(q.steady,phase)+q.slow*e+q.fast*Math.exp(-q.b*dt))};
 }
 return {
  configure(t,settings) {
   const before=physicalAt(t);
   segments.push(make(t,settings,before.phase,before.current,before.channels));
  },
  at(t) {
   const v=physicalAt(t);
   return {...v,channels:P.delayS.map((delay,ch)=>delay?physicalAt(t-delay).channels[ch]:v.channels[ch])};
  }
 };
}
