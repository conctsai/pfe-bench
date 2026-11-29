import {referenceTools} from '../shared/bench-metrology.js';
import {H} from './hay-geometry.js';
import {quantize, fromBalance} from './hay-physics.js';
import {hayMeterView, haySourceView, hayStandardsView, hayBridgeView} from './hay-render.js';

// Invert a MEASURED off-null voltage and the visible standard settings.
// This is ordinary phasor arithmetic; no seed, specimen or verifier access.
function inferSettings(m) {
 const omega=2*Math.PI*m.frequencyHz, xc=1/(omega*m.capUF*1e-6);
 const den=(H.r3Ohm+m.rsOhm)**2+xc*xc;
 const cRe=H.sourceRmsV*(m.rsOhm*(H.r3Ohm+m.rsOhm)+xc*xc)/den;
 const cIm=-H.sourceRmsV*H.r3Ohm*xc/den;
 const bRe=cRe+m.xMV/1000, bIm=cIm+m.yMV/1000, d=bRe*bRe+bIm*bIm;
 const R=H.r2Ohm*(H.sourceRmsV*bRe/d-1);
 const L=-H.r2Ohm*H.sourceRmsV*bIm/(d*omega); // H, inferred from detector
 if (!(R>0 && L>0)) throw Error('Hay reference requires a passive measured coil');
 const P=H.r2Ohm*H.r3Ohm, modulus=R*R+(omega*L)**2;
 return {
  rsOhm:quantize(P*R/modulus,H.rsMin,H.rsMax,H.rsResolution),
  capUF:quantize(modulus/(P*omega*omega*L)*1e6,H.capMin,H.capMax,H.capResolution)
 };
}

export function createLegacyHayPolicy(state, renderer, view, readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 function read() {
  const m=readDisplay();
  if(!m.power || m.xOverload || m.yOverload) throw Error('Hay reference requires an in-range powered display');
  summary.readings.push({...m});
  return m;
 }
 function* photo(name,caption,pose=hayMeterView()) {
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* tune(observation) {
  const next=inferSettings(observation);
  yield* turnTo('rs',next.rsOhm,()=>readDisplay().rsOhm,H.rsPitch);
  yield* turnTo('cap',next.capUF,()=>readDisplay().capUF,H.capPitch);
  yield wait(2);
 }
 function* actions() {
  note('overview','海氏电桥：串联电容标准测高品质因数线圈',false);
  yield* photo('circuit','核对 A–B 未知线圈、C–E–D 串联标准及两个比率臂',hayBridgeView());
  yield front();
  if(!readDisplay().power)yield camera.hit('power','press');
  yield* turnTo('frequency',1000,()=>readDisplay().frequencyHz,H.frequencyPitch);
  yield* turnTo('rs',80,()=>readDisplay().rsOhm,H.rsPitch);
  yield* turnTo('cap',.1400,()=>readDisplay().capUF,H.capPitch);
  yield wait(2);
  yield* photo('oscillator','读取交流源频率和额定有效值',haySourceView());
  yield front();
  const before=read();
  yield* photo('unbalanced','记录失衡时 B−C 的同相 X、正交 Y 电压');
  yield front();
  yield* tune(before);
  read();
  yield* photo('first-null','在 1 kHz 调节串联 Rs 和 Cs，使两个分量接近零');
  yield front();
  yield* turnTo('frequency',1500,()=>readDisplay().frequencyHz,H.frequencyPitch);
  yield wait(2);
  const shifted=read();
  yield* photo('frequency-shift','只改变频率：原标准值不再平衡，不能套用并联标准公式');
  yield front();
  yield* photo('frequency','复读当前工作频率',haySourceView());
  yield front();
  yield* tune(shifted);
  const balanced=read();
  if(Math.hypot(balanced.xMV,balanced.yMV)>.5) throw Error('Hay reference did not reach the readable null');
  yield* photo('null','重新平衡并确认 X、Y 均接近零');
  yield front();
  yield* photo('standards','读取平衡时的串联电阻 Rs 和电容 Cs',hayStandardsView());
  const {L,R}=fromBalance(balanced);
  note('result','用实际频率和有限损耗公式计算：L = '+L.toFixed(2)+' mH，R = '+R.toFixed(2)+' Ω',true,5.5);
  yield {action:'answer',L,R};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
