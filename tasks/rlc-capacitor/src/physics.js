// SI units. Exact transition of the continuous, passive series RLC state.
// The state is (capacitor voltage, inductor current), not a display amplitude.
import {samplePickups} from './pickup-physics.js';
export const TAU=2*Math.PI;
export const TIMES=[.02,.05,.1,.2,.5,1,2,5,10,20];
export const VOLTS=[.05,.1,.2,.5,1,2,5];
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function transition(L,C,R,t){
 const alpha=R/(2*L),d=alpha*alpha-1/(L*C);let c,b;
 if(Math.abs(d)<1e-9/(L*C)){const e=Math.exp(-alpha*t);c=e;b=t*e;}
 else if(d>0){const q=Math.sqrt(d),e1=Math.exp((-alpha+q)*t),e2=Math.exp((-alpha-q)*t);c=(e1+e2)/2;b=(e1-e2)/(2*q);}
 else {const q=Math.sqrt(-d),e=Math.exp(-alpha*t);c=e*Math.cos(q*t);b=e*Math.sin(q*t)/q;}
 return [c+alpha*b,b/C,-b/L,c-alpha*b];
}
export function dcStep(state,dt,p,u){const e=transition(p.L,p.C,p.R,dt),v=state[0]-u,i=state[1];return [u+e[0]*v+e[1]*i,e[2]*v+e[3]*i];}
export function sinePart(p,t){
 const w=TAU*p.f,x=w*p.L-1/(w*p.C),den=p.R*p.R+x*x,ir=p.amplitude*p.R/den,ii=-p.amplitude*x/den,a=p.phase+w*t,co=Math.cos(a),si=Math.sin(a);
 return [(ii*co+ir*si)/(w*p.C),ir*co-ii*si];
}
export function sampleSegment(seg,t){
 const dt=Math.max(0,t-seg.t),p=seg.p;
 if(p.wave!=='SINE'||!p.power)return dcStep(seg.state,dt,p,p.power?seg.level:0);
 const a=sinePart(p,0),b=sinePart(p,dt),e=transition(p.L,p.C,p.R,dt),v=seg.state[0]-a[0],i=seg.state[1]-a[1];
 return [b[0]+e[0]*v+e[1]*i,b[1]+e[2]*v+e[3]*i];
}
export function makeSegment(s,t,state){
 const phase=(s.drivePhase+TAU*s.knobs.frequency*(t-s.driveEpoch))%TAU,p={L:s.circuit.L,C:s.circuit.C,R:s.circuit.R+(s.circuit.ESR??0)+s.circuit.sense+s.circuit.source+s.knobs.resistance,f:s.knobs.frequency,amplitude:s.knobs.amplitude,phase,wave:s.switches.wave,power:s.output};
 return {t,state:[...state],pickups:[...(s.pickupState??[0,0,0])],pickupLink:s.switches.calibration??'MEAS',p,level:Math.cos(phase)>=0?p.amplitude:-p.amplitude};
}
export function at(s,t){
 if(t<0)return {state:[0,0],pickups:[0,0,0],u:0,input:0,sense:0,cap:0};const a=s.history;let lo=0,hi=a.length-1;
 while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(a[mid].t<=t)lo=mid;else hi=mid-1;}
 const seg=a[lo],state=sampleSegment(seg,t),p=seg.p,phase=p.phase+TAU*p.f*(t-seg.t),u=p.power?(p.wave==='SINE'?p.amplitude*Math.cos(phase):seg.level):0;
 return {state,pickups:s.task==='rlc-capacitor'?samplePickups(seg,Math.max(0,t-seg.t),s.circuit):[0,0,0],u,input:u-state[1]*s.circuit.source,sense:state[1]*s.circuit.sense,cap:state[0]+state[1]*(s.circuit.ESR??0)};
}
export function evolve(s,dt){
 const end=s.time+dt;
 if(s.switches.wave==='SQUARE'&&s.output){
  let t=s.time,guard=0;
  while(t<end-1e-12){
   const phase=s.drivePhase+TAU*s.knobs.frequency*(t-s.driveEpoch),next=(Math.floor((phase-Math.PI/2)/Math.PI+1e-10)+1)*Math.PI+Math.PI/2;
   const boundary=t+(next-phase)/(TAU*s.knobs.frequency);
   if(boundary>end+1e-12)break;
   const sample=at(s,boundary),state=sample.state;s.pickupState=sample.pickups;const seg=makeSegment(s,boundary,state);seg.level=-s.history.at(-1).level;s.history.push(seg);t=boundary;
   if(++guard>12000)throw Error('Excessive circuit transitions');
  }
 }
 s.time=end;const sample=at(s,end);s.stateVector=sample.state;s.pickupState=sample.pickups;
 // Keep complete recent scope windows, plus a valid transition anchor.
 const cutoff=end-.6;while(s.history.length>1&&s.history[1].t<cutoff)s.history.shift();
}
export function circuitChanged(s){
 const sample=at(s,s.time),state=sample.state;s.stateVector=state;s.pickupState=sample.pickups;s.history.push(makeSegment(s,s.time,state));
}
export function settings(s){return {time:TIMES[Math.round(s.knobs.time)],v1:VOLTS[Math.round(s.knobs.volts1)],v2:VOLTS[Math.round(s.knobs.volts2)],gain:.5+.5*s.knobs.variable};}
// S gain and negative-input balance are actual +/-25% analog adjustments.
// C+ and C- are separately filtered before subtraction, so common voltage
// conversion cannot be represented by a single capacitor-channel gain.
export function pickupSensitivity(s,point=s.switches.channel2){
 if(s.task!=='rlc-capacitor')return 1;
 return point==='SENSE'?.81*(1+.1*s.knobs.trimSense):1.13;
}
export function channels(s,t){
 const a=at(s,t),sense=s.switches.channel2==='SENSE';
 const v=s.task==='rlc-capacitor'?(sense?a.pickups[0]:a.pickups[1]-(1.17+.1*s.knobs.trimCap)*a.pickups[2]):sense?a.sense:a.cap;
 return [a.input,pickupSensitivity(s)*v];
}
function triggerVoltage(s,t,ch,cfg){
 if(s.switches[ch?'coupling2':'coupling1']==='GND')return 0;
 return channels(s,t)[ch]*cfg.gain;
}
export function acquire(s){
 const cfg=settings(s),window=cfg.time*.01,ch=s.switches.triggerSource==='CH1'?0:1,sg=s.switches.slope==='+'?1:-1,threshold=s.knobs.triggerLevel;
 let start=s.time-window,triggered=false,previous=null;
 const since=s.acquisitionSince??0,hold=()=>s.capture?{...s.capture,held:true}:{at:s.time,triggered:false,held:true,points:[]};
 // A newly selected input cannot supply a whole waveform from before the
 // relay/range change. Time is controlled by wait, not by UI wall time.
 if(s.time-since<window-1e-12)return hold();
 const search=Math.max(window,2/s.knobs.frequency);
 for(let j=0;j<=1600;j++){const t=s.time-window-search+j*search/1600;if(t<since){previous=null;continue;}const v=triggerVoltage(s,t,ch,cfg)-threshold;
  if(previous&&previous.v*sg<0&&v*sg>=0){start=previous.t+(t-previous.t)*(-previous.v)/(v-previous.v);triggered=true;}previous={t,v};}
 if(!triggered&&s.switches.triggerMode==='NORMAL')return hold();
 const n=s.instrument.kind==='digital'?1024:1600,points=[];
 for(let j=0;j<n;j++){const t=start+j*window/(n-1),values=channels(s,t);
  if(s.instrument.kind==='digital')for(let ch=0;ch<2;ch++){const div=ch?cfg.v2:cfg.v1,v=s.switches[ch?'coupling2':'coupling1']==='GND'?0:values[ch]*cfg.gain;values[ch]=clamp(Math.round(v/div*512),-2048,2047)/512*div;}
  points.push([j/(n-1)*10-5,...values]);}
 return {at:s.time,start,window,triggered,held:false,revision:s.acquisitionRevision,point:s.switches.channel2,link:s.switches.calibration??'MEAS',points};
}
export function traces(s){
 if(!s.power||!s.capture?.points.length)return [];const cfg=settings(s),channels=s.switches.trace==='DUAL'?[0,1]:[s.switches.trace==='CH1'?0:1];
 const sample=(v,ch)=>{const div=ch?cfg.v2:cfg.v1,y=s.instrument.kind==='digital'?v/div:s.switches[ch?'coupling2':'coupling1']==='GND'?0:v/div*cfg.gain;return y+s.knobs.vertical;};
 if(s.switches.mode==='XY')return [{color:'#a6f19a',alpha:1,channel:0,points:s.capture.points.map(p=>[sample(p[1],0)+s.knobs.horizontal,sample(p[2],1)])}];
 return channels.map(ch=>({color:ch?'#ffd875':'#79e5b0',alpha:1,channel:ch,points:s.capture.points.map(p=>[p[0]*(s.capture.window/(cfg.time*.01))+s.knobs.horizontal,sample(p[ch+1],ch)])}));
}
export function traceReadback(s){
 const lines=traces(s),out={};if(s.switches.mode!=='TIME')return out;
 for(const line of lines){const points=line.points.filter(p=>p[0]>=-5&&p[0]<=5).map(p=>[p[0],clamp(p[1],-4,4)]);if(!points.length)continue;const ys=points.map(p=>p[1]),low=Math.min(...ys),high=Math.max(...ys),center=(low+high)/2,crossings=[],falling=[],zeroFalling=[],zeroRising=[];
  for(let j=1;j<points.length;j++){const a=points[j-1],b=points[j];if(a[1]<center&&b[1]>=center)crossings.push(a[0]+(b[0]-a[0])*(center-a[1])/(b[1]-a[1]));if(a[1]>center&&b[1]<=center)falling.push(a[0]+(b[0]-a[0])*(center-a[1])/(b[1]-a[1]));if(a[1]>0&&b[1]<=0)zeroFalling.push(a[0]+(b[0]-a[0])*(-a[1])/(b[1]-a[1]));if(a[1]<0&&b[1]>=0)zeroRising.push(a[0]+(b[0]-a[0])*(-a[1])/(b[1]-a[1]));}
  out[line.channel?'ch2':'ch1']={low:Math.round(low*100)/100,high:Math.round(high*100)/100,crossings:crossings.map(x=>Math.round(x*100)/100),falling:falling.map(x=>Math.round(x*100)/100),zeroFalling:zeroFalling.map(x=>Math.round(x*100)/100),zeroRising:zeroRising.map(x=>Math.round(x*100)/100),clipped:low<=-4||high>=4};
 }
 if(out.ch1?.crossings.length&&out.ch2?.crossings.length){const period=out.ch1.crossings.length>1?out.ch1.crossings[1]-out.ch1.crossings[0]:1000/(s.knobs.frequency*settings(s).time);let d=out.ch2.crossings[0]-out.ch1.crossings[0];while(d>period/2)d-=period;while(d< -period/2)d+=period;out.lag=Math.round(d*100)/100;}
 return out;
}
