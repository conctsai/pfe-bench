import {driveAt} from './drive.js';

export const TIMES=[.05,.1,.2,.5,1,2,5];
export const VOLTS=[.005,.01,.02,.05,.1,.2,.5,1,2,5];
export const KNOB_RATE=10;
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

export function settings(state){
 return {time:TIMES[Math.round(state.knobs.time)],ch1:VOLTS[Math.round(state.knobs.ch1)],ch2:VOLTS[Math.round(state.knobs.ch2)]};
}

function at(s,time){
 let segment=s.segments[0];
 for(let i=s.segments.length-1;i>=0;i--){
  if(s.segments[i].start<=time){segment=s.segments[i];break;}
 }
 if(time<0)return [0,0];
 const {current,derivative}=driveAt(segment,time,s.series);
 return [s.shunt*current,segment.burden*driveAt(segment,time,s.series).secondary];
}

export function acquire(s){
 const scale=settings(s),window=10*scale.time/1000,latest=s.time-window;
 // Rising CH1 crossing of the computed voltage waveform. If none is present,
 // the scope sweeps freely over the latest interval.
 let start=latest,triggered=false;
 if(latest>0){
  const step=1/(32*s.frequency);
  let right=latest,vr=at(s,right)[0];
  for(let i=1;i<=96;i++){
   const left=latest-i*step,vl=at(s,left)[0];
   if(vl<0&&vr>=0){
    start=left+(right-left)*(-vl)/(vr-vl);
    triggered=true;
    break;
   }
   right=left;
   vr=vl;
  }
 }
 const digital=s.instrument.kind==='digital';
 const samples=Array.from({length:1025},(_,i)=>{
  const values=at(s,start+window*i/1024);
  if(!digital)return values;
  return values.map((value,ch)=>{
   const gain=ch?scale.ch2:scale.ch1;
   const code=clamp(Math.round(value/gain*512),-2048,2047);
   return code/512*gain;
  });
 });
 return {window,samples,triggered};
}

export function plotted(s){
 const scale=settings(s);
 if(!s.power)return {scale,lines:[]};
 const quant=s.instrument.kind==='digital'?1/512:1/200;
 const {window,samples}=s.capture;
 const divisions=window*1000/scale.time;
 const lines=['ch1','ch2'].map((key,channel)=>{
  let clipped=false;
  const points=[];
  for(let i=0;i<samples.length;i++){
   const x=-5+divisions*i/(samples.length-1);
   if(x>5+1e-8)break;
   const raw=samples[i][channel]/scale[key];
   if(Math.abs(raw)>=3.985)clipped=true;
   const y=clamp(Math.round(raw/quant)*quant,-3.99,3.99);
   points.push([x,y]);
  }
  return {key,points,clipped};
 });
 return {scale,lines,triggered:s.capture.triggered};
}
