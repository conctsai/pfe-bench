import {referenceTools} from '../shared/bench-metrology.js';
import {meterView,valveView,chamberView} from './geometry.js';
import {speedFromTriplet} from './physics.js';

export function createPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,front,wait}=referenceTools(state,renderer,view);
 // The only metrology input is the same quantized observation painted on the
 // screen/volume plate. No pump parameters, gas state, seed or target is read.
 const display=()=>readDisplay();
 const row=()=>{
  const d=display(),r={timeS:d.timeS,pressurePa:d.pressurePa};
  if(!r || !Number.isFinite(r.pressurePa)) throw Error('In-range recorded pressure required');
  return {...r};
 };
 function* photo(name,caption,pose) {
  yield front();
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* record() { /* An observation is copied to the author's notes. */ }
 function* actions() {
  note('overview','真空获得与测量：测量标记压力处、V1 全开且 V2 关闭时的腔口有效抽速。',false,4);
  const plate=display();
  yield* photo('plate',`铭牌：腔体及端口总体积 ${plate.volumeL.toFixed(3)} L；标记绝对压力 ${plate.markedPa.toFixed(3)} Pa。`,chamberView(state));
  yield* photo('valve','V1 为四圈隔离阀，顺时针开大；V2 为微量进气阀。抽气时关闭 V2 并全开 V1。',valveView(state));
  yield front();
  yield camera.hit('valve','turn',-4);
  yield camera.hit('inlet','turn',-4);
  if(!display().pump) yield camera.hit('pump','press');
  yield wait(6); // Also tolerates a retained, initially non-equilibrium gauge.

  // Prepare using ordinary valves and actual pressure feedback, not a reset.
  if(display().pressurePa===null || display().pressurePa>60) {
   yield camera.hit('valve','turn',4);
   for(let i=0;display().pressurePa===null || display().pressurePa>52;i++) {
    if(i===45) throw Error('Pumpdown preparation did not reach measuring band');
    yield wait(2);
   }
   yield camera.hit('valve','turn',-4);
  }
  if(display().pressurePa<42) {
   yield camera.hit('inlet','turn',4);
   for(let i=0;display().pressurePa<45;i++) {
    if(i===40) throw Error('Metering inlet did not reach measuring band');
    yield wait(1);
   }
   yield camera.hit('inlet','turn',-4);
  }
  yield camera.hit('zero','press');
  yield wait(6);
  yield* record(); const isolated0=row();
  yield wait(16);
  yield* record(); const isolated1=row();
  const volume=display().volumeL;
  const gasLoad=volume*(isolated1.pressurePa-isolated0.pressurePa)/(isolated1.timeS-isolated0.timeS);
  summary.readings.push({kind:'隔离',...isolated0},{kind:'隔离',...isolated1});
  yield* photo('background',`V1 关闭、V2 关闭：压力缓慢上升。由两次带时标读数得背景气负荷约 ${gasLoad.toFixed(3)} Pa·L/s，不能把它当成零。`,meterView(state));

  yield front();
  yield camera.hit('zero','press'); // Clock/log only: pressure is not reset.
  yield camera.hit('valve','turn',4);
  const samples=[];
  for(let i=0;i<3;i++) {
   yield wait(8);
   yield* record();
   const r=row();
   if(r.pressurePa<1 || r.pressurePa>100) throw Error('A sample left the engraved speed plateau');
   samples.push(r);summary.readings.push({kind:'抽气',...r});
  }
  yield* photo('pumpdown',`全开抽气，先等待超过十倍真空计时间常数。记录三组等间隔 8.00 s 读数；仪表保留原有 0.001 Pa 精度。`,meterView(state));
  const speed=speedFromTriplet(volume,samples);
  const ratio=(samples[1].pressurePa-samples[2].pressurePa)/(samples[0].pressurePa-samples[1].pressurePa);
  summary.readings.push({kind:'数据处理',volumeL:volume,intervalS:8,ratio,gasLoadPaLps:gasLoad,speedLps:speed});
  note('result',`恒定气负荷下 P(t)=Q/S+A·exp(−St/V)。相邻压差比 r=${ratio.toFixed(5)}，S=−V·ln(r)/Δt≈${speed.toFixed(3)} L/s。标记压力位于铭牌所示平台内。`,true,6);
  yield {action:'answer',speed};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
