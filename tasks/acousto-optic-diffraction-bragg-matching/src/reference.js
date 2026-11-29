import {referenceTools} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {sourceView,buttonView,meterView,calibrationView,crystalView,detectorView} from './render.js';

export function createPolicy(state,renderer,view,read) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const setFrequency=f=>turnTo('frequency',f,()=>read().frequencyMHz,G.frequency.pitch);
 const setPower=p=>turnTo('amplitude',p,()=>read().setPowerW,G.amplitude.pitch);
 function* select(order) {
  for(let i=0;read().order!==order;i++) {
   if(i===3) throw Error('Order selector did not respond');
   yield camera.hit('order','press');
  }
 }
 function reading() {
  const d=read();
  if(d.status!=='OK'||d.xMm===null) throw Error('CCD peak is not measurable');
  // Explicit whitelist: only numbers actually printed on the instrument LCD.
  return {frequencyMHz:d.frequencyMHz,order:d.order,xMm:d.xMm,
   intensityMw:d.intensityMw,wavelengthNm:d.wavelengthNm,distanceMm:d.distanceMm};
 }
 function* photo(name,caption,pose) {
  yield front();
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* actions() {
  note('overview','声光衍射：从射频频率与一级光斑位移测量晶体中的声速。',false,4);
  yield* photo('calibration','先读铭牌上的真空波长 λ₀ 与空气光程 L；两种构型的标定不同。',calibrationView(state));
  yield* photo('crystal','查看透明声光晶片、横向换能器和标定光路；薄片有效厚度为 0.10 mm。',crystalView(state));
  yield front();
  if(read().rf) {yield camera.hit('rf','press');yield wait(1.8);}
  if(read().laser)yield camera.hit('laser','press');
  // Exercise both real end stops with RF disabled. These are public encoder
  // settings, not an inspection of the mechanical report or the specimen.
  yield* setFrequency(G.frequency.min);yield* setPower(G.amplitude.min);
  yield* photo('lowstop','射频输出关闭：检查频率 30.00 MHz、功率 0.00 W 下限。',sourceView(state));
  // The source closeup leaves both encoder surfaces visible for real hits.
  yield* setFrequency(G.frequency.max);yield* setPower(G.amplitude.max);
  yield* photo('highstop','检查 90.00 MHz、1.60 W 上限；两旋钮全程分别为 12 圈和 16 圈，射频仍关闭。',sourceView(state));
  yield front();
  yield camera.hit('laser','press');
  yield* photo('button','激光按钮压入 0.60 mm；观察真实环形导向座。等待后按钮回弹，输出状态保持。',buttonView(state));
  yield front();
  yield* select(0);
  yield wait(1.8);
  const zero=reading();summary.readings.push(zero);
  yield* photo('zero',`关闭射频，读零级位置 x₀ = ${zero.xMm.toFixed(2)} mm；记录真空波长和晶片出口到探测面的距离。`,meterView(state));
  yield front();
  yield* setPower(.64);yield* setFrequency(42);
  yield camera.hit('rf','press');yield wait(1.8);
  yield* photo('drive','开启射频，设为 42.00 MHz、0.64 W；功率只改变各级光强，不改变衍射角。',sourceView(state));
  yield front();yield* select(1);
  const rows=[];
  for(const [i,f] of [42,64,84].entries()) {
   if(i) {yield front();yield* setFrequency(f);yield wait(.6);}
   const d=reading();rows.push(d);summary.readings.push(d);
   yield* photo('point'+(i+1),`第 ${i+1} 组：f = ${d.frequencyMHz.toFixed(2)} MHz，一级光斑 x₊₁ = ${d.xMm.toFixed(2)} mm。`,meterView(state));
   if(i===0)yield* photo('pattern','探测面上的零级与正负一级光斑；刻线为实际毫米，监视器显示同一条 CCD 强度剖面。',detectorView(state));
  }
  let ff=0,fs=0;
  for(const d of rows) {
   const dx=d.xMm-zero.xMm,f=d.frequencyMHz*1e6;
   const sinTheta=dx/Math.hypot(d.distanceMm,dx);
   ff+=f*f;fs+=f*sinTheta;
  }
  const speed=zero.wavelengthNm*1e-9*ff/fs;
  note('result',`由 sinθ = (x₊₁−x₀)/√(L²+(x₊₁−x₀)²)，拟合 sinθ 对 f 的斜率；声速约 ${speed.toFixed(0)} m/s。使用外部角，不再乘折射率。`,true,6);
  yield {action:'answer',speed};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
