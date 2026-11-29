// SI units. Exact transition of the continuous, passive series RLC state.
// The state is (capacitor voltage, inductor current), not a display amplitude.
import {analogDeflection} from './calibration.js';
import {generatorEnabled,driveSegment,nextDriveBoundary} from './generator.js';
import {frontParameters,sampleFrontEnd} from './acquisition.js';
import {conditionerParameters,sampleConditioner} from './conditioner.js';
export const TAU=2*Math.PI;
export const TIMES=[.02,.05,.1,.2,.5,1,2,5,10,20];
export const VOLTS=[.05,.1,.2,.5,1,2,5];
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function transition(L,C,R,t,G=0){
 // exp(A t), A=[-G/C,1/C;-1/L,-R/L]. G is a real shunt across C.
 const alpha=(R/L+G/C)/2,det=(1+R*G)/(L*C),d=alpha*alpha-det;let c,b;
 if(Math.abs(d)<1e-9*det){const e=Math.exp(-alpha*t);c=e;b=t*e;}
 else if(d>0){const q=Math.sqrt(d),e1=Math.exp((-alpha+q)*t),e2=Math.exp((-alpha-q)*t);c=(e1+e2)/2;b=(e1-e2)/(2*q);}
 else {const q=Math.sqrt(-d),e=Math.exp(-alpha*t);c=e*Math.cos(q*t);b=e*Math.sin(q*t)/q;}
 return [c+(alpha-G/C)*b,b/C,-b/L,c+(alpha-R/L)*b];
}
export function dcStep(state,dt,p,u){
 const G=p.G??0,e=transition(p.L,p.C,p.R,dt,G),v0=u/(1+p.R*G),i0=G*v0,v=state[0]-v0,i=state[1]-i0;
 return [v0+e[0]*v+e[1]*i,i0+e[2]*v+e[3]*i];
}
export function sinePart(p,t){
 const w=TAU*p.f,G=p.G??0,wC=w*p.C,yd=G*G+wC*wC,zr=G/yd,zi=-wC/yd;
 const r=p.R+zr,x=w*p.L+zi,den=r*r+x*x,amp=p.amplitude*(p.driveScale??1),ir=amp*r/den,ii=-amp*x/den;
 const vr=zr*ir-zi*ii,vi=zr*ii+zi*ir,a=p.phase+w*t,co=Math.cos(a),si=Math.sin(a);
 return [vr*co-vi*si,ir*co-ii*si];
}
export function sampleSegment(seg,t){
 const dt=Math.max(0,t-seg.t),p=seg.p;
 if(dt===0)return [...seg.state];
 if(p.wave!=='SINE'||!p.power)return dcStep(seg.state,dt,p,p.power?seg.level*(p.driveScale??1):0);
 const a=sinePart(p,0),b=sinePart(p,dt),e=transition(p.L,p.C,p.R,dt,p.G??0),v=seg.state[0]-a[0],i=seg.state[1]-a[1];
 return [b[0]+e[0]*v+e[1]*i,b[1]+e[2]*v+e[3]*i];
}
export function makeSegment(s,t,state,frontMemory=s.frontMemory??0,conditionerMemory=s.conditionerMemory??0){
 const phase=(s.drivePhase+TAU*s.knobs.frequency*(t-s.driveEpoch))%TAU;
 const p={L:s.circuit.L,C:s.circuit.C,R:s.circuit.R+(s.circuit.ESR??0)+s.circuit.sense+s.circuit.source+s.knobs.resistance,f:s.knobs.frequency,amplitude:s.knobs.amplitude,phase,wave:s.switches.wave,power:s.output};
 const drive=driveSegment(s,t);if(drive){p.f=drive.f;p.phase=drive.phase;}
 return {t,state:[...state],p,level:drive?drive.level:Math.cos(phase+1e-9)>=0?p.amplitude:-p.amplitude,front:frontParameters(s),frontMemory,conditioner:conditionerParameters(s),conditionerMemory};
}
export function at(s,t){
 if(t<0)return {state:[0,0],u:0,input:0,sense:0,cap:0};const a=s.history;let lo=0,hi=a.length-1;
 while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(a[mid].t<=t)lo=mid;else hi=mid-1;}
 const seg=a[lo],state=sampleSegment(seg,t),p=seg.p,phase=p.phase+TAU*p.f*(t-seg.t),u=p.power?(p.wave==='SINE'?p.amplitude*Math.cos(phase):seg.level):0;
 const input=(p.driveScale??1)*u-state[1]*(p.sourceR??s.circuit.source),sense=state[1]*(p.senseR??s.circuit.sense),cap=state[0]+state[1]*(s.circuit.ESR??0);
 const sensor=sampleFrontEnd(seg,t,state),conditioned=sampleConditioner(seg,t);
 return {state,u,input,sense,cap,...(sensor?{frontMemory:sensor.memory,measured2:sensor.value}:{}),...(conditioned!==null?{conditionerMemory:conditioned,conditioned2:conditioned}:{})};
}
export function evolve(s,dt){
 const end=s.time+dt;
 if((s.switches.wave==='SQUARE'||generatorEnabled(s))&&s.output){
  let t=s.time,guard=0;
  while(t<end-1e-12){
   const boundary=nextDriveBoundary(s,t);
   if(boundary>end+1e-12)break;
   const a=at(s,boundary),seg=makeSegment(s,boundary,a.state,a.frontMemory,a.conditionerMemory);s.history.push(seg);t=boundary;
   if(++guard>16000)throw Error('Excessive circuit transitions');
  }
 }
 s.time=end;const current=at(s,end);s.stateVector=current.state;s.frontMemory=current.frontMemory??0;s.conditionerMemory=current.conditionerMemory??0;
 // Keep complete recent scope windows, plus a valid transition anchor.
 const cutoff=end-.6;while(s.history.length>1&&s.history[1].t<cutoff)s.history.shift();
}
export function circuitChanged(s){
 const a=at(s,s.time),state=a.state;s.stateVector=state;s.frontMemory=a.frontMemory??0;s.conditionerMemory=a.conditionerMemory??0;s.history.push(makeSegment(s,s.time,state));
}
export function settings(s){return {time:TIMES[Math.round(s.knobs.time)],v1:VOLTS[Math.round(s.knobs.volts1)],v2:VOLTS[Math.round(s.knobs.volts2)],gain:.5+.5*s.knobs.variable};}
// Both triggering and the CRT sample the same charge-driven front-end output.
function channels(s,t){const a=at(s,t),point=s.switches.channel2;return [a.input,a.conditioned2??a.measured2??(point==='SENSE'?a.sense:point==='INPUT'?a.input:a.cap)];}
export function acquire(s){
 const cfg=settings(s),window=cfg.time*.01,ch=s.switches.triggerSource==='CH1'?0:1,sg=s.switches.slope==='+'?1:-1,threshold=s.knobs.triggerLevel;
 let start=s.time-window,triggered=false,previous=null;
 const search=Math.max(window,2/s.knobs.frequency);
 for(let j=0;j<=1600;j++){const t=s.time-window-search+j*search/1600,v=channels(s,t)[ch]-threshold;
  if(previous&&previous.v*sg<0&&v*sg>=0){start=previous.t+(t-previous.t)*(-previous.v)/(v-previous.v);triggered=true;}previous={t,v};}
 if(!triggered&&s.switches.triggerMode==='NORMAL')return s.capture?{...s.capture,held:true}: {at:s.time,triggered:false,held:true,points:[]};
 const n=s.instrument.kind==='digital'?1024:1600,points=[];
 for(let j=0;j<n;j++){const t=start+j*window/(n-1),values=channels(s,t);
  if(s.instrument.kind==='digital')for(let ch=0;ch<2;ch++){const div=ch?cfg.v2:cfg.v1,v=s.switches[ch?'coupling2':'coupling1']==='GND'?0:values[ch]*cfg.gain;values[ch]=clamp(Math.round(v/div*512),-2048,2047)/512*div;}
  points.push([j/(n-1)*10-5,...values]);}
 return {at:s.time,start,window,triggered,held:false,points};
}
export function traces(s){
 if(!s.power||!s.capture?.points.length)return [];const cfg=settings(s),channels=s.switches.trace==='DUAL'?[0,1]:[s.switches.trace==='CH1'?0:1];
 const sample=(v,ch)=>{const div=ch?cfg.v2:cfg.v1,y=s.instrument.kind==='digital'?v/div:s.switches[ch?'coupling2':'coupling1']==='GND'?0:analogDeflection(s,ch,v/div*cfg.gain);return y+s.knobs.vertical;};
 if(s.switches.mode==='XY')return [{color:'#a6f19a',alpha:1,channel:0,points:s.capture.points.map(p=>[sample(p[1],0)+s.knobs.horizontal,sample(p[2],1)])}];
 return channels.map(ch=>({color:ch?'#ffd875':'#79e5b0',alpha:1,channel:ch,points:s.capture.points.map(p=>[p[0]*(s.capture.window/(cfg.time*.01))+s.knobs.horizontal,sample(p[ch+1],ch)])}));
}
export function traceReadback(s){
 const lines=traces(s),out={};if(s.switches.mode!=='TIME')return out;
 for(const line of lines){const points=line.points.filter(p=>p[0]>=-5&&p[0]<=5).map(p=>[p[0],clamp(p[1],-4,4)]);if(!points.length)continue;const ys=points.map(p=>p[1]),low=Math.min(...ys),high=Math.max(...ys),center=(low+high)/2,crossings=[];
  for(let j=1;j<points.length;j++){const a=points[j-1],b=points[j];if(a[1]<center&&b[1]>=center)crossings.push(a[0]+(b[0]-a[0])*(center-a[1])/(b[1]-a[1]));}
  out[line.channel?'ch2':'ch1']={low:Math.round(low*100)/100,high:Math.round(high*100)/100,crossings:crossings.map(x=>Math.round(x*100)/100)};
 }
 if(out.ch1?.crossings.length&&out.ch2?.crossings.length){const period=out.ch1.crossings.length>1?out.ch1.crossings[1]-out.ch1.crossings[0]:1000/(Number(s.knobs.frequency.toFixed(1))*settings(s).time);let d=out.ch2.crossings[0]-out.ch1.crossings[0];while(d>period/2)d-=period;while(d< -period/2)d+=period;out.lag=Math.round(d*100)/100;}
 return out;
}
