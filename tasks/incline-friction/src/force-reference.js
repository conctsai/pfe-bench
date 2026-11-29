import {referenceTools} from '../shared/bench-metrology.js';
import {scopeView,probeView,forceTrackView,tractionBlockView} from './traction-geometry.js';

export function createForcePolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const read=()=>readDisplay();
 function* photo(name,caption,pose=scopeView()) {
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* cursor(t) {
  yield* turnTo('cursor',t,()=>read().cursor?.t??0,.1);
  return structuredClone(read().cursor);
 }
 function* actions() {
  note('HF-overview','同一斜面在 0° 插销锁定；串联测力探头与有限刚度牵引链，独立编码尺记录滑块位移。',false);
  yield* photo('HF-specimen','原接触鞋与 40 mm 旗片保留；新增光学尺读取 x，牵引线在固定高度保持水平。',tractionBlockView(state));
  yield front();
  const initial=read();
  if(initial.angleDeg!==0||Math.abs(initial.forceN)>.01)throw Error('Need a horizontal, unloaded tow probe');
  summary.readings.push({kind:'normal-load calibration',massG:initial.massG,normalN:initial.normalN,g:initial.g,angleDeg:initial.angleDeg,forceZeroN:initial.forceN});
  yield* photo('HF-normal','读已去除轨面自重的支承合力 N、实测总质量 M；不把传感器量程当作法向载荷。');
  yield front();
  yield* turnTo('speed',60,()=>read().speedSettingMmS,10);
  yield camera.hit('clear','press');yield camera.hit('record','press');yield camera.hit('motor','press');
  yield wait(.25);
  yield* photo('HF-ramp','启动速度驱动。滑块尚未移动时，柔性链逐渐伸长，力的上升来自真实弹性及黏性响应。',probeView(state));
  yield front();for(let i=0;i<3;i++)yield wait(.25);
  yield* photo('HF-transition','200 Hz 采集记录起滑前峰值及随后回落；曲线不是恒力或匀速运动的预设轨迹。');
  yield front();for(let i=0;i<18;i++)yield wait(.25);
  yield camera.hit('record','press');yield camera.hit('motor','press');yield wait(.6);
  yield* photo('HF-acquired','冻结真实 F–t 数据；停止电机不清除采集，也不复位滑块。');
  const r=read(),peakTime=r.peakTime,peakN=r.peakN;
  if(!(peakN>0&&peakTime>0&&r.recordedSeconds>=5))throw Error('Incomplete force acquisition');
  const before=yield* cursor(Math.max(0,peakTime-.01));
  const after=yield* cursor(peakTime+.10);
  if(Math.abs(before.xMm-initial.rulerMm)>.2||after.xMm-before.xMm<.3)throw Error('Peak must bracket actual static-to-sliding transition');
  yield* cursor(peakTime);
  summary.readings.push({kind:'sampled onset',peakN,peakTime,before,after});
  yield* photo('HF-peak',`峰值保持 ${peakN.toFixed(3)} N；起滑前后独立尺标 ${before.xMm.toFixed(1)} → ${after.xMm.toFixed(1)} mm。`);
  const points=[];
  for(const t of [2,3,4,5])points.push(yield* cursor(t));
  const velocities=points.slice(1).map((p,i)=>(p.xMm-points[i].xMm)/((p.t-points[i].t)*1000));
  if(points.some(p=>p.contact!=='FREE')||Math.min(...velocities)<=0||Math.max(...velocities)-Math.min(...velocities)>.002)
   throw Error('Independent displacement check did not establish steady sliding');
  const mean=points.reduce((sum,p)=>sum+p.forceN,0)/points.length,N=initial.normalN;
  const mu_s=peakN/N,mu_k=mean/N;
  summary.readings.push({kind:'steady raw force and displacement',points,velocitiesMS:velocities,normalN:N});
  yield* photo('HF-steady',`等间隔尺标给出速度 ${velocities.map(v=>(v*1000).toFixed(1)).join('、')} mm/s；确认匀速后平均平台力 ${mean.toFixed(3)} N。`);
  yield front();yield* photo('HF-travel','有限行程、同一试件和真实伸长的牵引链；编码器验证的是滑块速度，不是电机设定值。',forceTrackView());
  note('HF-result',`用实测法向载荷 N=${N.toFixed(3)} N，μ_s=F峰/N≈${mu_s.toFixed(3)}，μ_k=F均/N≈${mu_k.toFixed(3)}。`,true,5);
  yield {action:'answer',mu_s,mu_k};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
