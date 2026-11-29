import {referenceTools} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {bridgeView,sourceView,fixtureView,calibrationView} from './render.js';

export function createPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 // Positions are obtained from the quantized frequency counter, not a target.
 const setFrequency=f=>turnTo('frequency',Math.log10(f),
  ()=>Math.log10(readDisplay().fKHz),G.logPitch);
 const read=()=>{
  const d=readDisplay();
  if(d.status!=='READY'||d.overload||![d.fKHz,d.capacitancePf,d.conductanceNS].every(Number.isFinite))
   throw Error('参考流程需要已落座、稳定且未过载的电桥读数');
  return {fKHz:d.fKHz,CpPf:d.capacitancePf,GpNS:d.conductanceNS};
 };
 function* photo(name,caption,pose) {
  yield front();
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* measure(f,name,caption) {
  yield front();
  yield* setFrequency(f);
  yield wait(2.4);
  const d=read(); summary.readings.push(d);
  yield* photo(name,`${caption}：${d.fKHz.toFixed(3)} kHz，Cp = ${d.CpPf.toFixed(2)} pF，Gp = ${d.GpNS.toFixed(1)} nS`,bridgeView(state));
  return d;
 }
 function* actions() {
  note('overview','介电谱：由储能与损耗的频率响应测量单一弛豫时间',false);
  yield* photo('fixture','识别试样、上电极护环和升降丝杆；先检查接触状态',fixtureView(state));
  yield front();
  if(!readDisplay().power) yield camera.hit('power','press');
  yield camera.hit('lift','turn',20);
  yield wait(2.4);
  yield* photo('seated','顺时针落座至机械止挡；电极不能压入试样',fixtureView(state));
  yield* photo('calibration','查看铭牌：接触态被动等效电路、几何尺寸、寄生电容、量程分度与额定激励',calibrationView(state));
  const a=yield* measure(2,'low','第一频点，记录储能电容与并联电导');
  yield* photo('source','核对真实频率计与小信号激励；频率旋钮每圈改变半个十倍频程',sourceView(state));
  const b=yield* measure(4,'middle','频率加倍，等待积分读数稳定');
  const c=yield* measure(8,'high','再次加倍；储能下降而损耗电导增加');
  // Both estimates use only the numbers printed on the bridge LCD.
  const R=(a.CpPf-b.CpPf)/(b.CpPf-c.CpPf);
  const u2=(4*R-1)/(16-4*R);
  const tauStorageUs=Math.sqrt(u2)/(2*Math.PI*a.fKHz*1000)*1e6;
  // For one Debye branch, ΔGp = -ΔCp / tau. Constant leak and stray cancel.
  const tauLossUs=1000*(a.CpPf-c.CpPf)/(c.GpNS-a.GpNS);
  if(!(u2>0)||!Number.isFinite(tauLossUs)||tauLossUs<=0||
   Math.abs(tauStorageUs-tauLossUs)>.03*tauLossUs)
   throw Error('量化读数的储能与损耗交叉检查不一致');
  summary.readings.push({calculation:'仅由屏幕读数计算',R,tauStorageUs,tauLossUs});
  yield* photo('verification',`三点储能法得 ${tauStorageUs.toFixed(2)} µs；电容／电导差分得 ${tauLossUs.toFixed(2)} µs，恒定漏电与寄生电容已消去`,bridgeView(state));
  note('result',`提交弛豫时间 τ ≈ ${tauLossUs.toFixed(2)} µs；没有把总损耗峰当成弛豫峰`,true,5.5);
  yield {action:'answer',tau:tauLossUs};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
