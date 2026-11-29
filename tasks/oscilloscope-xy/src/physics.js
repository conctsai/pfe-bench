// Electrical quantities in V, Hz and seconds. No qualification-dependent traces.
export const TIMES=[.02,.05,.1,.2,.5,1,2,5,10,20,50]; // milliseconds/division
export const VOLTS=[.05,.1,.2,.5,1,2,5];
export const TAU=2*Math.PI;
export const settings=s=>({time:TIMES[Math.round(s.knobs.time)],v1:VOLTS[Math.round(s.knobs.volts1)],v2:VOLTS[Math.round(s.knobs.volts2)],gain:1+(1-s.knobs.variable)*.5,probe:s.switches.probe==='×10'?10:1});
export function referencePhase(s,t){const p=s.referenceHistory.findLast(p=>p.time<=t)??s.referenceHistory[0];return p.phase+TAU*p.frequency*(t-p.time);}
function referenceFrequency(s,t){return (s.referenceHistory.findLast(p=>p.time<=t)??s.referenceHistory[0]).frequency;}
function inputSignal(s,t){
 if(!s.banks)return s.signal;
 const bank=s.banks.inputHistory.findLast(event=>event.time<=t)??s.banks.inputHistory[0];
 return s.banks.signals[bank.index];
}
export function steadyVoltage(s,ch,t,coupling=s.switches['coupling'+ch]){
 if(coupling==='GND'||!s.power)return 0;
 const source=ch===1?inputSignal(s,t):{frequency:referenceFrequency(s,t),amplitude:s.knobs.amplitude,offset:0,phase:0},bw=s.instrument.kind==='analog'?20000000:50000;
 let amplitude=source.amplitude/Math.sqrt(1+(source.frequency/bw)**2),phase=(ch===1?TAU*source.frequency*t+source.phase:referencePhase(s,t)+s.knobs.phase)-Math.atan(source.frequency/bw),offset=source.offset;
 if(coupling==='AC'){const x=source.frequency/10;amplitude*=x/Math.sqrt(1+x*x);phase+=Math.atan(1/x);offset=0;}
 return (offset+amplitude*Math.sin(phase))/(ch===1?settings(s).probe:1);
}
export function voltage(s,ch,t){
 let v=steadyVoltage(s,ch,t);const transient=s.couplingTransient[ch];
 if(s.switches['coupling'+ch]==='AC'&&transient&&t>=transient.time)v+=transient.kick*Math.exp(-(t-transient.time)*TAU*10);
 return v;
}
function lastTrigger(s,deadline){
 const source=s.switches.triggerSource;if(source==='EXT')return null;const ch=source==='CH1'?1:2;
 if(s.switches['coupling'+ch]==='GND'||!s.power)return null;
 const f=ch===1?inputSignal(s,deadline).frequency:referenceFrequency(s,deadline),span=Math.max(4/f,.003),n=Math.max(256,Math.ceil(span*f*40)),level=s.knobs.triggerLevel,sign=s.switches.slope==='+'?1:-1;
 let newer=deadline,newValue=sign*(voltage(s,ch,newer)-level);
 for(let j=1;j<=n;j++){
  const older=deadline-j*span/n,oldValue=sign*(voltage(s,ch,older)-level);
  if(oldValue<0&&newValue>=0){let lo=older,hi=newer;for(let k=0;k<24;k++){const mid=(lo+hi)/2;if(sign*(voltage(s,ch,mid)-level)>=0)hi=mid;else lo=mid;}return (lo+hi)/2;}
  newer=older;newValue=oldValue;
 }return null;
}
export function acquire(s){
 if(!s.power)return {records:[],triggered:false,at:s.time,mode:s.switches.mode};
 const digital=s.instrument.kind==='digital',xy=s.switches.mode==='XY',cfg=settings(s),window=(xy&&!s.banks?(digital?.04:.06):10*cfg.time/1000)*1.19,N=digital?1024:2048,records=[];
 let deadline=s.time-window,triggered=false;
 const count=digital?1:6;
 for(let k=0;k<count;k++){
  let start=xy?deadline:lastTrigger(s,deadline),locked=start!==null&&!xy;
  if(start===null){if(s.switches.triggerMode==='NORMAL')break;start=Math.floor(deadline/window)*window;}
  triggered||=locked;
  const samples=[];
  for(let j=0;j<N;j++){
   const t=start+j*window/(N-1);let a=voltage(s,1,t),b=voltage(s,2,t);
   // The digitizer spans eight divisions at the acquisition gain; over-range
   // voltages clip in the ADC. Later scale changes cannot restore lost samples.
   if(digital){const qa=8*cfg.v1*cfg.gain/255,qb=8*cfg.v2/255;a=Math.max(-128*qa,Math.min(127*qa,Math.round(a/qa)*qa));b=Math.max(-128*qb,Math.min(127*qb,Math.round(b/qb)*qb));}
   samples.push([t,a,b]);
  }
  records.push({start,window,samples,alpha:digital?1:Math.exp(-k*.28)});deadline=start-window;
 }
 if(!records.length&&digital&&s.switches.triggerMode==='NORMAL'&&s.capture?.records.length)return {...s.capture,triggered:false,held:true};
 return {records,triggered,at:s.time,mode:s.switches.mode,held:false};
}
export function traces(s){
 const cfg=settings(s);if(!s.power)return [];
 return s.capture.records.flatMap(record=>{
  // TIME/XY selects display coordinates; STOP freezes the paired samples,
  // not the display controls. capture.mode records how the buffer was acquired.
  if(s.switches.mode==='XY')return [{alpha:record.alpha,color:'#76df97',points:record.samples.map(([t,a,b])=>[s.knobs.horizontal+b/cfg.v2,s.knobs.vertical+a/(cfg.v1*cfg.gain)])}];
  const channels=s.switches.trace==='DUAL'?[1,2]:s.switches.trace==='CH2'?[2]:[1];
  return channels.map(ch=>({alpha:record.alpha,color:ch===1?'#7be29c':'#edc168',channel:ch,points:record.samples.map(row=>[(row[0]-record.start)/(cfg.time/1000*1.19)-5+s.knobs.horizontal,(ch===1?s.knobs.vertical:0)+row[ch]/(ch===1?cfg.v1*cfg.gain:cfg.v2)])}));
 });
}
// Author-side reading from the same plotted trace coordinates as the screen.
// It does not inspect hidden signal parameters.
export function traceReadback(s){
 const t=traces(s).find(t=>t.channel===1)??traces(s).find(t=>t.channel===2);if(!t)return null;
 const points=t.points.filter(([x])=>x>=-5&&x<=5);if(points.length<3)return null;
 const ys=points.map(p=>p[1]),lo=Math.min(...ys),hi=Math.max(...ys),center=(lo+hi)/2,cross=[];
 for(let j=1;j<points.length;j++)if(points[j-1][1]<center&&points[j][1]>=center){const [x0,y0]=points[j-1],[x1,y1]=points[j];cross.push(x0+(center-y0)/(y1-y0)*(x1-x0));}
 const period=cross.length>1?(cross.at(-1)-cross[0])/(cross.length-1):null;
 return {low:lo,high:hi,center,period,cycles:cross.length-1,clipped:lo< -4||hi>4};
}
