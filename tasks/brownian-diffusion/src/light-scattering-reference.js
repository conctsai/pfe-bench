import {referenceTools} from '../shared/bench-metrology.js';
import {S,scatteringScreenView,scatteringControlView,scatteringOpticsView} from './light-scattering-geometry.js';

export function createScatteringPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 // Whitelist the numbers printed on the LCD. In particular no field, RNG,
 // specimen parameters, seed, model correlation or fitted quantity is read.
 const read=()=>{
  const {power,shutter,angleDeg,wavelengthNm,mediumIndex,periodMs,apertureUs,
   cursorA,cursorB,a,b,sampleCount,capacity,acquisitionS,meanV,recording,clipped}=readDisplay();
  return {power,shutter,angleDeg,wavelengthNm,mediumIndex,periodMs,apertureUs,
   cursorA,cursorB,a,b,sampleCount,capacity,acquisitionS,meanV,recording,clipped};
 };
 const set=(id,key,x,pitch)=>turnTo(id,x,()=>read()[key],pitch);
 function* photo(name,caption,pose=scatteringScreenView()) {
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* finishRecord() {
  while(read().sampleCount<read().capacity) {
   const r=read();yield wait(Math.min(2.048,(r.capacity-r.sampleCount)*r.periodMs*.001));
  }
  if(read().recording)throw Error('Acquisition clock did not hold at capacity');
 }
 function* measure() {
  yield* set('cursorA','cursorA',1,S.cursor.pitch);
  const start=read().a.excess;
  if(!(start>.1) || read().clipped>20)throw Error('Insufficient unsaturated homodyne signal');
  // Select a usable range by observed contrast, not a hidden relaxation time.
  let left=1,right=128;
  for(const n of [2,4,8,16,32,64,128]) {
   yield* set('cursorA','cursorA',n,S.cursor.pitch);
   left=n;if(read().a.excess<.78*start)break;
  }
  for(const n of [2,4,8,16,32,64,128].filter(n=>n>left)) {
   yield* set('cursorB','cursorB',n,S.cursor.pitch);
   right=n;if(read().b.excess<.28*start)break;
  }
  if(right<=left)throw Error('Decay is outside the selected sampling window');
  const rows=[];
  for(let i=0;i<5;i++) {
   const n=Math.round(left+(right-left)*i/4);
   yield* set('cursorB','cursorB',n,S.cursor.pitch);
   const r=read(),p=r.b;
   if(!(p.excess>0) || p.pairs<100000)throw Error('Insufficient finite intensity pairs');
   rows.push({angleDeg:r.angleDeg,lag:n,tauS:p.tauMs*.001,excess:p.excess,pairs:p.pairs});
  }
  summary.readings.push(...rows);
  const mx=rows.reduce((s,r)=>s+r.tauS,0)/rows.length;
  const my=rows.reduce((s,r)=>s+Math.log(r.excess),0)/rows.length;
  const rate=-rows.reduce((s,r)=>s+(r.tauS-mx)*(Math.log(r.excess)-my),0)
   /rows.reduce((s,r)=>s+(r.tauS-mx)**2,0);
  const r=read(),q=4*Math.PI*r.mediumIndex/(r.wavelengthNm*.001)*Math.sin(r.angleDeg*Math.PI/360);
  const result={kind:'measured log-slope',angleDeg:r.angleDeg,acquisitionS:r.acquisitionS,
   meanV:r.meanV,ratePerS:rate,qPerUm:q,diffusion:rate/(2*q*q)};
  summary.readings.push(result);return result;
 }
 function* actions() {
  note('dls-overview','动态光散射：读散射角、真空波长和介质折射率；采集强度而不是跟踪显微粒子。',false);
  yield* photo('dls-optical-path','激光沿固定轴照明稀单分散悬液，径向接收臂收集散射光；无本振，16 个空间散斑分别检测。',scatteringOpticsView());
  yield front();if(!read().power)yield camera.hit('power','press');
  if(!read().shutter)yield camera.hit('shutter','press');
  yield* set('angle','angleDeg',60,S.angle.pitch);
  yield* set('period','periodMs',.25,S.period.pitch);
  yield* photo('dls-controls','角度编码器驱动接收臂，Δt 决定采样时钟；A/B 只选择相关时延，TRACE PAGE 回看原始采样。',scatteringControlView());
  yield front();yield camera.hit('record','press');
  yield wait(.032);
  yield* photo('dls-intensity-early','前 128 次采样：下方 CH 01 波动及 16 格散斑来自真实随机场的探测电压，采样间隔 0.250 ms。');
  yield front();yield wait(.032);
  yield* photo('dls-intensity-later','再经过 32 ms，显示下一段实测强度；时钟推进且波形改变。相关函数随有限样本逐渐收敛。');
  yield front();yield* finishRecord();
  const first=yield* measure();
  yield* photo('dls-decay-60',`60°：32768 次/通道，采集 ${first.acquisitionS.toFixed(4)} s。五个正相关点拟合 ln(g₂−1)，测得衰减斜率 ${first.ratePerS.toFixed(2)} s⁻¹。`);
  yield front();yield* set('angle','angleDeg',90,S.angle.pitch);
  yield* photo('dls-angle-90','转至 90°：接收轴和散射矢量同时变化；改变几何会清除旧缓存，不能混合两个角度的强度记录。',scatteringOpticsView());
  yield front();yield camera.hit('record','press');yield wait(.064);
  yield* photo('dls-second-acquisition','在同样采样时钟下重新测量另一散射角，观察更快的强度相关衰减。');
  yield front();yield* finishRecord();
  const second=yield* measure();
  yield* photo('dls-decay-90',`90°：同样由五个有限样本相关点得斜率 ${second.ratePerS.toFixed(2)} s⁻¹；曲线和数字均来自第二段实测记录。`);
  const ratio=second.ratePerS/first.ratePerS,expected=(second.qPerUm/first.qPerUm)**2;
  summary.readings.push({kind:'angle cross-check',observedRateRatio:ratio,geometryQSquaredRatio:expected});
  yield front();
  yield* photo('dls-q-check',`两角度的实测斜率比 ${ratio.toFixed(3)}；由波长、折射率与角度算出的 q² 比 ${expected.toFixed(3)}。同频强度相关的斜率是 2Dq²，不是 Dq²。`);
  const diffusion=(first.diffusion+second.diffusion)/2;
  note('dls-answer',`各角度先用 λ₀ 换算为 µm，D=斜率/(2q²)。两次结果 ${first.diffusion.toFixed(4)}、${second.diffusion.toFixed(4)}，平均 ${diffusion.toFixed(4)} µm²/s。`);
  yield {action:'answer',diffusion};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
