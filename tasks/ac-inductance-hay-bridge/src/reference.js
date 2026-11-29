import {referenceTools,nearest} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {meterView,standardsView} from './render.js';

export function createPolicy(state,renderer,view) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const quantum=state.variant==='digital'?.1:1;
 const reading=()=>({xMV:nearest(state.xMV,quantum),yMV:nearest(state.yMV,quantum),r4Ohm:state.r4Ohm,capUF:state.capUF});
 const product=G.r2*G.r3,omega=2*Math.PI*G.frequencyHz;

 function* photo(name,caption,pose=meterView(state)) {
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function inferSettings(observation) {
  const a=1+G.r3/observation.r4Ohm;
  const b=G.r3*omega*observation.capUF*1e-6;
  const leftX=G.sourceRmsV*a/(a*a+b*b)+observation.xMV/1000;
  const leftY=-G.sourceRmsV*b/(a*a+b*b)+observation.yMV/1000;
  const d=leftX*leftX+leftY*leftY;
  const resistance=G.r2*(G.sourceRmsV*leftX/d-1);
  const inductance=-G.r2*G.sourceRmsV*leftY/(d*omega);
  return {
   r4:Math.max(G.r4Min,Math.min(G.r4Max,Math.round(product/resistance))),
   cap:Math.max(G.capMin,Math.min(G.capMax,nearest(inductance/product*1e6,.002))),
  };
 }
 function* actions() {
  note('overview','通过交流电桥测量线圈的电感和等效串联电阻',false);
  if(!state.power) yield camera.hit('power','press');
  yield* turnTo('r4',720,()=>state.r4Ohm,G.r4Pitch);
  yield* turnTo('cap',1.2,()=>state.capUF,G.capPitch);
  yield wait(1.6);
  const before=reading();
  summary.readings.push(before);
  yield* photo('unbalanced','记录失衡时的同相和正交检测信号');
  yield front();
  const next=inferSettings(before);
  yield* turnTo('r4',next.r4,()=>state.r4Ohm,G.r4Pitch);
  yield* turnTo('cap',next.cap,()=>state.capUF,G.capPitch);
  yield wait(1.6);
  const balanced=reading();
  summary.readings.push(balanced);
  yield* photo('null','调节电阻和电容标准，复核两个检测分量接近零');
  yield front();
  yield* photo('standards','读取平衡时的电阻标准和电容标准',standardsView());
  const L=product*balanced.capUF*.001;
  const R=product/balanced.r4Ohm;
  note('result','由平衡时的标准值计算，电感 '+L.toFixed(1)+' mH，串联电阻 '+R.toFixed(1)+' Ω',true,5.5);
  yield {action:'answer',L,R};
 }
 const it=actions();
 return {next:()=>it.next().value??null};
}
