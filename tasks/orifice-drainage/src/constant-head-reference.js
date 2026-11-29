import {referenceTools} from '../shared/bench-metrology.js';
import {CH} from './constant-head-geometry.js';
import {chMeterView,chCalibrationView,chLevelView,chJetView,chOverflowView} from './constant-head-render.js';

export function createConstantHeadPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 // Recorder compatibility: the same chapter objects and public action indices.
 state.referenceChapters=summary.chapters;
 const read=()=>{const r=readDisplay();if(r.overload||![r.headMm,r.massG,r.elapsedS].every(Number.isFinite))throw Error('需要有效的质量、水头与时间读数');return r;};
 function* photo(name,caption,p=chMeterView()) {
  note(name,caption);yield camera.lookAt(p.target,p.horizontal,p.vertical,p.zoom);
 }
 function* actions() {
  note('overview','初态全景：左侧独立溢流堰、孔口、接水漏斗与称量支路；这幅初态不表示水头已稳定。',false);
  yield front();
  summary.initial=read();
  const r=summary.initial;
  yield* photo('initial',`初态实屏：h = ${r.headMm.toFixed(1)} mm，m = ${r.massG.toFixed(1)} g，t = ${r.elapsedS.toFixed(2)} s；供水设定 ${r.feedMlS.toFixed(1)} mL/s、${r.pump?'开':'关'}，闸板 ${r.gatePercent.toFixed(1)}%，${r.overflowing?'有溢流':'无溢流'}，${r.timerRunning?'集水 / 运行':'旁路 / 保持'}。单帧不能证明已调节。`);
  yield front();
  yield* photo('calibration','记录孔径、密度、重力加速度；240 mm 是溢流堰顶，不是实际工作水头。',chCalibrationView());
  yield front();yield camera.hit('reset','press');yield camera.hit('gate','turn',-4);
  yield* turnTo('feed',70,()=>read().feedMlS,CH.feedPitchMlS);
  if(!read().pump)yield camera.hit('pump','press');
  yield camera.hit('gate','turn',4);
  summary.regulation=[read()];yield wait(5);summary.regulation.push(read());
  yield* photo('approach','补水与孔口排水同时发生，液面仍在运动。只有出现持续溢流且读数稳定，才开始计量。',chLevelView());
  yield front();
  let stable=0;
  for(let i=0;stable<2;i++) {
   if(i>=24)throw Error('供水未建立稳定溢流');
   const before=read();yield wait(5);const after=read();summary.regulation.push(after);
   stable=after.overflowing&&Math.abs(after.headMm-before.headMm)<=.1?stable+1:0;
  }
  yield* photo('overflow','独立溢流支路排走多余补水。堰上水层有有限厚度，必须读取真实水头。',chOverflowView());
  yield front();yield* photo('equilibrium',`连续溢流，工作水头 ${read().headMm.toFixed(1)} mm；孔口保持全开。`);
  yield front();yield wait(2);yield camera.hit('empty','press');yield wait(2);yield camera.hit('tare','press');
  yield* photo('prepare','旁路排水时排空接水箱并去皮；孔口、补水和溢流始终运行，不重新开关孔口来计时。');
  const estimates=[],flows=[];
  for(const [i,duration] of [20,30].entries()) {
   yield front();yield camera.hit('reset','press');const start=read();
   yield camera.hit('timer','press');yield wait(duration/2);const during=read();
   yield* photo(i===0?'collect':'repeat',i===0?'孔口连续射流进入漏斗，换向器接通称量支路；这里只观察流路，不从射程推算流量系数。':`第二次集水中途实屏：h = ${during.headMm.toFixed(1)} mm，m = ${during.massG.toFixed(1)} g，t = ${during.elapsedS.toFixed(2)} s；质量仍含冲击和动态响应。`,i===0?chJetView():chMeterView());
   yield front();yield wait(duration/2);yield camera.hit('timer','press');yield wait(2);
   const end=read();
   if(![start,during,end].every(r=>r.overflowing&&r.gatePercent===100)||Math.max(start.headMm,during.headMm,end.headMm)-Math.min(start.headMm,during.headMm,end.headMm)>.2)
    throw Error('计量期间水头不恒定');
   const massG=end.massG-start.massG,timeS=end.elapsedS-start.elapsedS;
   if(!(massG>100&&timeS>0))throw Error('没有有效的定时集水');
   const c=end.calibration,headMm=(start.headMm+during.headMm+end.headMm)/3;
   const area=Math.PI*(c.holeMm/2000)**2;
   // Only the rendered, quantized mass, time, head and plate constants enter.
   estimates.push((massG/1000)/(c.rho*area*Math.sqrt(2*c.g*headMm/1000)*timeS));
   flows.push(massG/c.rho*1000/timeS);
   summary.readings.push({trial:i+1,start,during,end,massG:Number(massG.toFixed(1)),timeS,headMm});
   yield* photo(i===0?'first':'second',`第 ${i+1} 次旁路末读数：h = ${end.headMm.toFixed(1)} mm，m = ${end.massG.toFixed(1)} g，t = ${end.elapsedS.toFixed(2)} s。起点 m = ${start.massG.toFixed(1)} g；Δm = ${massG.toFixed(1)} g，Δt = ${timeS.toFixed(2)} s。`);
  }
  if(Math.abs(flows[0]-flows[1])/flows[0]>.005)throw Error('两次质量/时间比不一致');
  const coefficient=Number(((estimates[0]+estimates[1])/2).toFixed(4));
  note('result','本屏保留第二次旁路称量。用两段质量差、时间差和实测恒水头计算并提交；仪器不显示流量系数。这是本次采用的方法，不限制其他物理上成立的测法。',true,5.5);
  yield {action:'answer',coefficient};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
