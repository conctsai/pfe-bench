// Custom buffered CH2 charge-storage follower. Engineering model, not a
// manufacturer's oscilloscope specification. A matched differential pair
// splits fixed tail current Ib with ratio exp((vin-vout)/VT); current mirrors
// subtract the two currents into C. Negative feedback gives the tanh law.
// Ideal trimmed buffers isolate both this stage and the preceding RC divider.
import {sampleSegment} from './physics.js';
import {sampleFrontEnd} from './acquisition.js';
export const CONDITIONER={capacitance:10e-9,bias:22e-6,thermalVoltage:.026,compliance:10,step:4e-6};
export function conditionerParameters(s){return s.task==='rlc'&&s.instrument.kind==='analog'?{...CONDITIONER}:null;}
export function chargeRate(input,output,p=CONDITIONER){
 const rate=p.bias/p.capacitance*Math.tanh((input-output)/(2*p.thermalVoltage));
 return output>=p.compliance&&rate>0||output<=-p.compliance&&rate<0?0:rate;
}
// Segment-local numerical state history. Query order cannot change the result:
// fixed-grid RK4 steps are retained and a final fractional step is computed
// from the preceding anchor. The cache is private numerical work, not readout.
const caches=new WeakMap();
export function sampleConditioner(seg,t){
 const p=seg.conditioner;if(!p)return null;
 const elapsed=Math.max(0,t-seg.t),h=p.step,n=Math.floor(elapsed/h+1e-10);
 let cache=caches.get(seg);
 const input=dt=>{const time=seg.t+dt;return sampleFrontEnd(seg,time,sampleSegment(seg,time)).value;};
 if(!cache){cache={values:[seg.conditionerMemory??0],input:input(0)};caches.set(seg,cache);}
 const integrate=(time,y,step,x0)=>{
  const xh=input(time+step/2),x1=input(time+step),a=chargeRate(x0,y,p),b=chargeRate(xh,y+a*step/2,p),c=chargeRate(xh,y+b*step/2,p),d=chargeRate(x1,y+c*step,p);
  return {value:Math.max(-p.compliance,Math.min(p.compliance,y+step*(a+2*b+2*c+d)/6)),input:x1};
 };
 while(cache.values.length<=n){
  const j=cache.values.length-1,v=integrate(j*h,cache.values[j],h,cache.input);
  cache.values.push(v.value);cache.input=v.input;
 }
 const rem=Math.max(0,elapsed-n*h),y=cache.values[n];
 return rem<1e-13?y:integrate(n*h,y,rem,input(n*h)).value;
}
