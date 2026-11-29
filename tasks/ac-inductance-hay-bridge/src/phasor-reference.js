import {referenceTools} from '../shared/bench-metrology.js';
import {P} from './phasor-geometry.js';
import {phasorScopeView,phasorSourceView,phasorCircuitView,phasorCalibrationView} from './phasor-render.js';

// Calculation from the *displayed* RMS amplitudes, measured period/delay and the
// printed calibration card. The source's open-circuit amplitude is NOT VA.
export function fromScope(m) {
 const f=m.frequencyHz,w=2*Math.PI*f;
 const ratio=m.rmsV[0]/m.rmsV[1]*(P.gain[1]/P.gain[0])*
  Math.hypot(1,f/P.bandwidthHz[0])/Math.hypot(1,f/P.bandwidthHz[1]);
 const angle=w*m.lagUS*1e-6+Math.atan(f/P.bandwidthHz[0])-Math.atan(f/P.bandwidthHz[1])-
  w*(P.delayS[1]-P.delayS[0]);
 const rb=1/(1/P.referenceOhm+1/P.inputOhm[1]);
 return {L:rb*ratio*Math.sin(angle)/w*1e3,R:rb*(ratio*Math.cos(angle)-1)};
}

export function createPhasorPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const set=(id,field,value,pitch)=>turnTo(id,value,()=>readDisplay()[field],pitch);
 function read() {
  const visible=readDisplay(),m=visible.measurement;
  if(!visible.running||!visible.complete||!m.valid||m.rmsV.some(v=>!(v>0)))
   throw Error('Phasor reference requires a complete, unclipped sinusoidal acquisition');
  summary.readings.push(structuredClone(visible));
  return m;
 }
 function* photo(name,caption,pose=phasorScopeView()) {
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* actions() {
  note('phasor-overview','双通道幅相测量：信号源、串联参考电阻和同地示波器',false);
  yield* photo('phasor-ground','核对 A–线圈–B–参考电阻–G；两通道的屏蔽层都接 G',phasorCircuitView());
  yield front();
  yield* photo('phasor-calibration','读取通道增益、单极点带宽、时延与 1 MΩ 输入校准数据',phasorCalibrationView());
  yield front();
  if(!readDisplay().running)yield camera.hit('run','press');
  yield* set('frequency','frequencyHz',400,P.frequencyPitch);
  yield* set('amplitude','amplitudeV',2.4,P.amplitudePitch);
  yield* set('timebase','timebaseIndex',3,P.switchPitch);
  yield* set('ch1','ch1Index',4,P.switchPitch);
  yield* set('ch2','ch2Index',4,P.switchPitch);
  if(!readDisplay().output)yield camera.hit('output','press');
  yield wait(.00035);
  yield* photo('phasor-startup','输出接通后 0.35 ms：线圈电流和采集进度仍在真实时间中建立');
  yield front();
  yield wait(.08);
  const first=read();
  yield* photo('phasor-wave-400','400 Hz：两条同地波形、1 V/div、500 µs/div；记录 RMS 和 CH2 滞后时间');
  yield front();
  yield* photo('phasor-source-400','2.400 V RMS 为开路设定；50 Ω 源阻抗使 CH1 实测端电压不同',phasorSourceView());
  yield front();
  yield* set('frequency','frequencyHz',800,P.frequencyPitch);
  yield* set('timebase','timebaseIndex',2,P.switchPitch);
  yield* set('ch2','ch2Index',3,P.switchPitch);
  yield wait(.08);
  const second=read();
  yield* photo('phasor-wave-800','800 Hz：改为 200 µs/div、CH2 500 mV/div，再测两通道幅值和时差');
  yield front();
  yield* photo('phasor-source-800','复读第二个频率，检验相同线圈的实部与虚部能分别确定',phasorSourceView());
  yield front();
  yield camera.hit('run','press');
  yield* photo('phasor-hold','停止采集保留第二组原始波形；停止并不改变电路');
  const a=fromScope(first),b=fromScope(second);
  if(!(a.R>0&&a.L>0&&Math.abs(a.L-b.L)<.5&&Math.abs(a.R-b.R)<.7))
   throw Error('Independent frequency measurements are inconsistent');
  const L=(a.L+b.L)/2,R=(a.R+b.R)/2;
  note('phasor-result','按 Zx = (Rref∥Rin2)(VA/VB−1) 校正通道响应，两次测量平均：L = '+L.toFixed(2)+' mH，R = '+R.toFixed(2)+' Ω',true,6);
  yield {action:'answer',L,R};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
