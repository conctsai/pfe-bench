import {referenceTools} from '../shared/bench-metrology.js';
import {S} from './standard-geometry.js';
import {standardMeterView,standardSourceView,standardDialView,standardBoxView,
 standardBridgeView,standardCalibrationView,standardRatioView} from './standard-render.js';

// Only public controls, rounded detector readings and printed calibration values.
// No circuit inversion from private voltages, seeded specimen, targets or verifier.
export function createStandardPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const set=(id,field,value,pitch)=>turnTo(id,value,()=>readDisplay()[field],pitch);
 const rotor=value=>set('rotor','rotorDeg',Math.round(value*100)/100,S.rotorPitch);
 const box=value=>set('box','boxOhm',Math.round(value*100)/100,S.boxPitch);
 const bound=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
 const norm=m=>Math.hypot(m.xMV,m.yMV);
 function read(label) {
  const m=readDisplay();
  if(!m.power||m.xOverload||m.yOverload)throw Error('Comparison requires powered, in-range public detector data');
  summary.readings.push({...m,label,timeS:state.t});return m;
 }
 function* photo(name,caption,pose=standardMeterView()) {
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* actions() {
  note('standard-overview','标准电感比较桥：未知线圈、带自身损耗的电感标准、串联电阻箱和不等比率臂',false);
  yield* photo('standard-topology','核对 A–B 未知线圈；A–E 标准电感，E–C 电阻箱；B–D 为 1000 Ω，C–D 为 100 Ω',standardBridgeView());
  yield front();
  yield* photo('standard-ratio-arms','读取 P：B–D 为 1000.00 Ω，Q：C–D 为 100.00 Ω；臂的标号和方向不能颠倒',standardRatioView());
  yield front();
  yield* photo('standard-calibration','读取标准自身串联电阻 rs = 3.600 Ω；Ls 窗口和非均匀刻度均为已校准的 mH',standardCalibrationView());
  yield front();
  yield* set('frequency','frequencyHz',600,S.frequencyPitch);
  yield* rotor(90);yield* box(14);
  if(!readDisplay().power)yield camera.hit('power','press');
  yield wait(.04);
  yield* photo('standard-startup','输出接通后 0.04 s：两个电感电流和同步检波积分器按物理时间建立，不应立即读平衡');
  yield front();yield wait(2);
  let base=read('initial-unbalance');
  yield* photo('standard-unbalanced','600 Hz 下记录两个非零分量；只消去 X 或只消去 Y 都不足以平衡复阻抗');
  yield front();
  // Measured 2x2 sensitivity: perturb each physical control independently, then
  // use the two observed phase directions for a small manual Newton correction.
  // The hardware has no auto-null action; every movement below is a public turn.
  for(let iteration=0;iteration<7&&norm(base)>.08;iteration++) {
   const da=base.rotorDeg>176?-3:3,db=base.boxOhm>33?-1:1;
   yield* rotor(base.rotorDeg+da);yield wait(2);
   const a=read('rotor-probe-'+(iteration+1));
   if(iteration===0) {
    yield* photo('standard-rotor-response','只转动标准电感转子，记录 X、Y 的变化方向；齿轮每圈使转子转 18°');yield front();
   }
   yield* rotor(base.rotorDeg);yield* box(base.boxOhm+db);yield wait(2);
   const b=read('resistance-probe-'+(iteration+1));
   if(iteration===0) {
    yield* photo('standard-resistance-response','恢复电感后只增加电阻箱；第二个独立的相位响应决定损耗平衡');yield front();
   }
   const ax=(a.xMV-base.xMV)/(a.rotorDeg-base.rotorDeg),ay=(a.yMV-base.yMV)/(a.rotorDeg-base.rotorDeg);
   const bx=(b.xMV-base.xMV)/(b.boxOhm-base.boxOhm),by=(b.yMV-base.yMV)/(b.boxOhm-base.boxOhm);
   const determinant=ax*by-bx*ay;
   if(Math.abs(determinant)<.01)throw Error('Measured bridge sensitivities are not independent');
   const deltaA=(-base.xMV*by+base.yMV*bx)/determinant;
   const deltaB=(base.xMV*ay-base.yMV*ax)/determinant;
   yield* box(base.boxOhm);
   yield* rotor(bound(base.rotorDeg+bound(deltaA,-35,35),S.rotorMin,S.rotorMax));
   yield* box(bound(base.boxOhm+bound(deltaB,-15,15),S.boxMin,S.boxMax));
   yield wait(2);base=read('corrected-'+(iteration+1));
   if(iteration===0) {
    yield* photo('standard-first-correction','按两次实测响应联合修正两个旋钮；等待后继续微调，而不是把一次零读数当成两个条件');yield front();
   }
  }
  if(norm(base)>.08)throw Error('Comparison reference did not reach the readable complex null');
  yield* photo('standard-null-600','600 Hz：X、Y 同时接近零，标准臂和未知臂的复阻抗比例已平衡');yield front();
  yield* photo('standard-dial-final','读取平衡时的 Ls（mH），同时核对转子角度与非均匀标度',standardDialView());yield front();
  yield* photo('standard-box-final','读取平衡时电阻箱 Rb（Ω）；还须计入标准电感自身的 rs',standardBoxView());yield front();
  yield* set('frequency','frequencyHz',900,S.frequencyPitch);yield wait(2);
  const check=read('frequency-check');
  if(norm(check)>.15)throw Error('Two-frequency comparison null is inconsistent');
  yield* photo('standard-null-900','只改为 900 Hz，原标准值仍接近平衡；两个串联 R–L 臂的比例与频率无关');yield front();
  yield* photo('standard-frequency-final','复读源的频率与 1.000 V RMS 标定；不是用关断源获得零读数',standardSourceView());
  const ratio=check.calibration.pOhm/check.calibration.qOhm;
  const L=ratio*check.standardLmH,R=ratio*(check.boxOhm+check.calibration.standardLossOhm);
  note('standard-result','由 Zx/P = (Rb + rs + jωLs)/Q：L = (P/Q)Ls = '+L.toFixed(2)+
   ' mH；R = (P/Q)(Rb + rs) = '+R.toFixed(2)+' Ω。两个未知量同时提交。',true,6);
  yield {action:'answer',L,R};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
