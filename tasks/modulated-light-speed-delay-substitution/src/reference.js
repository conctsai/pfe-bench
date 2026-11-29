import {referenceTools} from '../shared/bench-metrology.js';
import {G,meterView,cellView,scaleView,legendView} from './geometry.js';

export function createPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const setX=x=>turnTo('path',x,()=>readDisplay().xMm,G.travel.pitchMm);
 const setF=f=>turnTo('frequency',f,()=>readDisplay().frequencyMHz,G.frequency.pitchMHz);
 function reading() {
  const r=readDisplay();
  if(!r.power||!r.locked||r.mode!=='ABS'||!Number.isFinite(r.phaseDeg))
   throw Error('需要稳定的绝对相位面板读数');
  const row={xMm:r.xMm,frequencyMHz:r.frequencyMHz,phaseDeg:r.phaseDeg,signalMv:r.signalMv};
  summary.readings.push(row);return row;
 }
 function* photo(name,caption,pose) {
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* actions() {
  note('总览','改变均匀介质中的双程光路，以调制包络相位差求传播速度。',false);
  yield* photo('光路','发射与接收位于同一端；移动浸没的折返镜，光在介质内往返两次。',cellView(state));
  yield front();
  yield* photo('校准','读取铭牌：光程变化为两倍位移；编码器单位毫米，频率单位兆赫，相位单位度。',legendView(state));
  yield front();
  if(!readDisplay().power)yield camera.hit('power','press');
  if(readDisplay().mode!=='ABS')yield camera.hit('zero','press');
  yield* setF(90);
  const a=60,b=G.layouts[state.variant].cell.maxMm-20;
  const rows=[];
  for(const [i,x] of [a,(a+b)/2,b].entries()) {
   if(i)yield front();
   yield* setX(x);yield wait(2);
   const r=reading();rows.push(r);
   yield* photo(['起点','中点','终点'][i],
    `第${i+1}组：位移 ${r.xMm.toFixed(1)} mm，频率 ${r.frequencyMHz.toFixed(2)} MHz，相位 ${r.phaseDeg.toFixed(1)}°。`,meterView(state));
  }
  yield front();
  yield* photo('行程尺','核对移动镜位置与毫米尺；屏幕的位移是单程距离，不是往返光程。',scaleView(state));
  // Unwrap adjacent OBSERVED phase readings, not an unquantized model value.
  const unwrapped=[rows[0].phaseDeg];
  for(let i=1;i<rows.length;i++) {
   let d=rows[i].phaseDeg-rows[i-1].phaseDeg;
   while(d<=-180)d+=360;while(d>180)d-=360;
   if(d<=0||d>=175)throw Error('相位步长不满足无歧义测量条件');
   unwrapped.push(unwrapped[i-1]+d);
  }
  const lengths=rows.map(r=>G.passes*r.xMm/1000);
  const meanL=lengths.reduce((s,v)=>s+v,0)/3,meanP=unwrapped.reduce((s,v)=>s+v,0)/3;
  const slope=lengths.reduce((s,l,i)=>s+(l-meanL)*(unwrapped[i]-meanP),0)/lengths.reduce((s,l)=>s+(l-meanL)**2,0);
  const speed=360*rows[0].frequencyMHz*1e6/slope;
  const residual=Math.max(...lengths.map((l,i)=>Math.abs(unwrapped[i]-(meanP+slope*(l-meanL)))));
  if(residual>.3)throw Error('三点相位读数不共线，请等待稳定或检查绕回');
  yield front();
  yield* photo('计算',`按相位对往返光程的斜率计算，传播速度约 ${speed.toExponential(3)} m/s；三点残差 ${residual.toFixed(2)}°。`,meterView(state));
  note('结果','提交的是介质中调制包络的传播速度，不是真空光速，也不是光学载波相速度。',true,5);
  yield {action:'answer',speed};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
