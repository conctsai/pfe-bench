import {referenceTools} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {twoSourceDeadTime,decayTwoSourceDeadTime} from './physics.js';
import {meterView,controlsView,detectorView} from './render.js';
import {createCoupledPolicy} from './coupled-reference.js';

export function createPolicy(state,renderer,view,readDisplay) {
 if(state.hardened)return createCoupledPolicy(state,renderer,view,readDisplay);
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const read=()=>readDisplay(); // Same quantized fields painted on the LCD.
 const records={};
 function* photo(name,caption,pose) {
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* select(A,B) {
  if(read().sourceA!==A) yield camera.hit('sourceA','press');
  if(read().sourceB!==B) yield camera.hit('sourceB','press');
 }
 function* measure(key,A,B,name,caption) {
  yield front();yield* select(A,B);
  const startS=read().hardened?read().ageS:undefined;
  yield camera.hit('start','press');
  const preset=read().gateSeconds;
  for(let left=preset;left>0;) {
   const dt=Math.min(120,left);yield wait(dt);left-=dt;
  }
  const r=read();
  if(!r.power||r.running||r.overflow||r.status!=='DONE'||r.time!==preset||!Number.isInteger(r.count))
   throw Error('Reference requires a completed, non-overflowing displayed gate');
  records[key]={N:r.count,T:r.time,...(r.hardened?{startS}:{})};
  summary.readings.push({channel:key,count:r.count,time_s:r.time,...(r.hardened?{startS}:{})});
  yield* photo(name,`${caption}: N = ${r.count}, T = ${r.time.toFixed(2)} s.`,meterView(state));
 }
 function* actions() {
  note('overview','Use four counts to measure the nonparalyzable dead time of the Geiger–Müller tube. Record background alone, source A, source B, and A and B together.',false,4.5);
  yield* photo('detector','Inspect the enclosed counting chamber. Select sources A and B independently and keep their geometry fixed during counting.',detectorView(state));
  yield front();
  if(!read().power)yield camera.hit('power','press');
  if(read().running)yield camera.hit('start','press');
  yield camera.hit('reset','press');
  if(read().hardened) {
   yield* turnTo('voltage',read().targetVoltageV,()=>read().voltageV,100);
   yield* turnTo('distanceA',35,()=>read().distanceAmm,20);
   yield* turnTo('distanceB',35,()=>read().distanceBmm,20);
  }
  yield* select(false,false);
  yield* turnTo('gate',1200,()=>read().gateSeconds,G.gatePitch);
  yield* photo('controls','Set the gate time to 1200 s. Each full turn changes the setting by 60 s and each division by 1 s, within the knob’s travel limits.',controlsView(state));
  yield* measure('background',false,false,'background','Close both source channels and measure the background count.');
  yield* measure('a',true,false,'source-a','Open only A and record the count, including background.');
  yield* measure('b',false,true,'source-b','Open only B and record the count, including background.');
  yield* measure('ab',true,true,'combined','Open both A and B and record the count, including background.');
  const rates=Object.fromEntries(Object.entries(records).map(([k,r])=>[k,r.N/r.T]));
  const tau=read().hardened?decayTwoSourceDeadTime(records):twoSourceDeadTime(rates);
  // Renewal-count uncertainty, propagated through the four-rate equation.
  let varF=0,dF=0;
  for(const key of ['background','a','b','ab']) {
   const m=rates[key],q=1-m*tau,sign=(key==='background'||key==='ab')?1:-1;
   const varianceM=records[key].N*q*q/(records[key].T**2);
   varF+=varianceM/q**4;dF+=sign*m*m/q**2;
  }
  const uncertaintyUS=Math.sqrt(varF)/Math.abs(dF)*1e6;
  const deadTime=tau*1e6;
  summary.estimate={deadTime,standardUncertaintyUS:uncertaintyUS};summary.controls={positive:{deadTime,expectedSuccess:true},wrong:{deadTime:deadTime*1.25,expectedSuccess:false}};
  yield front();
  yield* photo('record','Read the accumulated count and elapsed time.',meterView(state));
  note('result',`The measured dead time is ${deadTime.toFixed(1)} µs with statistical standard uncertainty ${uncertaintyUS.toFixed(1)} µs. Submit deadTime in µs.`,true,6);
  yield {action:'answer',deadTime:Number(deadTime.toFixed(2))};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
