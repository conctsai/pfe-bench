import {referenceTools} from '../shared/bench-metrology.js';
import {G,monitorView,calibrationView,headView} from './design-geometry.js';
import {inferStokes} from './design-metrology.js';

export function createRotatingReference(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const read=()=>readDisplay();
 function frame(){
  const f=read().frame;
  if(!f||f.overload)throw Error('Need a completed, unsaturated CCD frame');
  return {...f};
 }
 function* photo(name,caption,pose=monitorView()){
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 note('rr-overview','固定检偏器 A 与不可移出的旋转 Q；测瞳面图像的整束强度谐波。',false,4);
 function* actions(){
  yield* photo('rr-calibration','读取 Q 快轴零位、实际延迟、固定 A 轴角及消光比。',calibrationView());
  summary.calibration=read().calibration;
  yield front();
  if(read().running)yield camera.hit('motor','press');
  if(read().power)yield camera.hit('power','press');
  yield* turnTo('speed',12,()=>read().speed,G.speedPitch);
  yield* turnTo('exposure',.020,()=>read().exposure,G.exposurePitch);
  const difference=((-read().jog+540)%360)-180;
  if(Math.abs(difference)>1e-6)yield camera.hit('jog','turn',difference/G.jogPitch);
  // Read actual encoder after physical servo motion, not its position demand.
  for(let k=0;k<16;k++){
   yield wait(2);
   const r=read(),error=((r.encoder+540)%360)-180;
   if(Math.abs(error)<.03&&Math.abs(r.omega)<.02)break;
   if(k===15)throw Error('Spindle did not settle');
  }
  yield camera.hit('record','press');
  const darkFrame=frame(),dark=darkFrame.power;
  summary.dark=darkFrame;
  yield* photo('rr-dark',`关光源，20 ms 暗场积分读数 ${dark.toFixed(4)} mW。`);
  yield front();yield camera.hit('clear','press');
  yield camera.hit('power','press');yield camera.hit('motor','press');
  yield wait(2);
  yield* photo('rr-rotor','电机加速后连续旋转；A 的定位销和螺钉固定不动。',headView());
  yield wait(1);
  yield front();
  yield* photo('rr-live','瞳面像采用固定灰度标尺；编码器曝光均角与像素积分来自同一帧。');
  const rows=[];
  for(let k=0;k<32;k++){
   yield wait(.5);
   yield camera.hit('record','press');
   const row=frame();rows.push(row);summary.readings.push(row);
   if(k===7)note('rr-observation-2',`第 8 帧：θ̄=${row.angle.toFixed(2)}°，Σ=${row.power.toFixed(4)} mW；保留 2θ 项的符号。`,false);
   if(k===23)note('rr-observation-4',`第 24 帧：θ̄=${row.angle.toFixed(2)}°，Σ=${row.power.toFixed(4)} mW；同时保留常量与 4θ 项。`,false);
  }
  // No source state, source power, background, throughput or target access.
  const fit=inferStokes(rows,summary.calibration,dark);
  summary.fit=fit;
  summary.method='Dark-subtracted least squares: 1, cos2α, sin2α, cos4α, sin4α; encoder exposure-span MTF. Calibrated fixed analyzer; normalize fitted S0. No removal or complementary projections.';
  yield camera.hit('motor','press');yield wait(2);
  yield* photo('rr-harmonics',`32 个原生读数覆盖超过 180°；谐波残差 RMS=${fit.residualRMS.toFixed(5)} mW。`);
  const [s1,s2,s3]=fit.normalized.map(x=>Number(x.toFixed(5)));
  note('rr-result',`按 (+Y,−Z)、s3=2 Im(E0*E1)/S0：s1=${s1.toFixed(4)}，s2=${s2.toFixed(4)}，s3=${s3.toFixed(4)}。`,true,6);
  yield {action:'answer',s1,s2,s3};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
