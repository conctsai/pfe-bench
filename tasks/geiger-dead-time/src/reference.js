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
  yield* photo(name,`${caption}：N = ${r.count}，T = ${r.time.toFixed(2)} s。`,meterView(state));
 }
 function* actions() {
  note('overview','从本底、A、B、A+B 四次整数计数测量 G–M 管的非延长型死时间。',false,4.5);
  yield* photo('detector','观察封闭的虚拟计数室。A、B 独立选择，测量过程中不改变几何。',detectorView(state));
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
  yield* photo('controls','设积分时间 1200 s；旋钮每圈 60 s，每小格 1 s，有上下限。',controlsView(state));
  yield* measure('background',false,false,'background','两通道关闭，测本底');
  yield* measure('a',true,false,'source-a','只开 A，计数含本底');
  yield* measure('b',false,true,'source-b','只开 B，计数含本底');
  yield* measure('ab',true,true,'combined','同时开 A+B，计数含本底');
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
  yield* photo('record','当前原始计数与实时间读数。',meterView(state));
  note('result',`测得死时间约 ${deadTime.toFixed(1)} µs，统计标准不确定度约 ${uncertaintyUS.toFixed(1)} µs。提交 deadTime，单位 µs。`,true,6);
  yield {action:'answer',deadTime:Number(deadTime.toFixed(2))};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
