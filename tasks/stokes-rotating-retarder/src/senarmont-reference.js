import {referenceTools} from '../shared/bench-metrology.js';
import {G,meterView,calibrationView,compensatorView,signed180} from './senarmont-geometry.js';
import {fitNull,inferCompensation} from './senarmont-metrology.js';

export function createSenarmontReference(state,renderer,view,readDisplay){
 const {camera,summary,note,front,wait,turnTo}=referenceTools(state,renderer,view);
 const read=()=>readDisplay();
 function* photo(name,caption,pose=meterView()){
  yield front();note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* meterCamera(){
  yield front();const p=meterView();yield camera.lookAt(p.target,p.horizontal,p.vertical,p.zoom);
 }
 function* setAngle(id,value){
  const d=((value-read().demands[id]+540)%360)-180;
  if(Math.abs(d)>.004)yield camera.hit(id,'turn',d/G.anglePitch);
 }
 function* settled(){
  for(let k=0;k<12;k++){
   yield wait(2);
   if(!read().moving){yield wait(.4);return;}
  }
  throw Error('Sénarmont stage did not reach its public demand');
 }
 function measured(stage){
  const r=read();if(r.overload||r.moving)throw Error('Need settled, unsaturated native meters');
  const row={stage,angle:r.encoders.A,power:r.power,overload:r.overload,
   encoders:{...r.encoders},slide:r.slide,time:r.time,range:r.range};
  summary.readings.push(row);return row;
 }
 function* nullScan(stage,origin){
  const rows=[];
  // Locate a null over a complete 180-degree analyser period. These are
  // public handwheel turns, settled encoder reads, and manual STORE presses.
  for(let k=0;k<6;k++){
   yield* setAngle('A',origin+k*30);yield* settled();yield camera.hit('record','press');
   rows.push(measured(stage));
  }
  const coarse=fitNull(rows);
  // Physically visit both sides and the fitted minimum; never substitute a
  // computed minimum intensity or target angle for an observed reading.
  for(const offset of [-3,3,0]){
   yield* setAngle('A',Math.round((coarse.nullAngle+offset)*100)/100);
   yield* settled();yield camera.hit('record','press');rows.push(measured(stage));
  }
  return {rows,fit:fitNull(rows),observed:rows.at(-1)};
 }
 note('sm-overview','独立 P—X—Qc—A 光路；X 快轴定位在 +45°，载台只作横移，各片始终正入射。',false,4);
 function* actions(){
  yield* photo('sm-calibration','先读取 635 nm 的 Qc 标定、三个角度零位、X 快轴方向和消光比。',calibrationView());
  const cal=read().calibration;summary.calibration=cal;
  yield* meterCamera();
  if(read().lamp)yield camera.hit('power','press');
  while(read().range!==2)yield camera.hit('range','press');
  yield* setAngle('P',cal.zeros.P);yield* setAngle('Q',cal.zeros.Q);
  yield* setAngle('A',cal.zeros.A+90);
  yield* turnTo('X',G.slideMax,()=>read().slideDemand,G.slidePitch);
  yield* settled();yield camera.hit('record','press');
  const dark=measured('dark');summary.dark=dark;
  yield* photo('sm-dark',`关光源、X 停在 OUT：暗读数 ${dark.power.toFixed(4)} mW。起偏方向与 Q 快轴平行。`);
  yield camera.hit('power','press');yield wait(2);
  const baseline=yield* nullScan('baseline',cal.zeros.A);
  summary.baseline=baseline;
  yield* photo('sm-baseline',`X 移出后的实测消光基准 A₀=${baseline.fit.nullAngle.toFixed(3)}°；实际停在 ${baseline.observed.angle.toFixed(2)}°，I=${baseline.observed.power.toFixed(4)} mW。`);

  yield* turnTo('X',0,()=>read().slideDemand,G.slidePitch);
  yield wait(1.8);
  const slide=read().slide;
  yield* photo('sm-insertion','横移 X 回光轴；过渡时金属外环会遮光，必须等 IN 位稳定，不能把途中暗光当消光。',
   {horizontal:57,vertical:24,zoom:3.5,target:[G.sampleX+G.sampleHalfDepth+.2,G.axisY+slide+28,G.axisZ]});
  yield wait(1);yield* meterCamera();yield* settled();
  const parallel=yield* nullScan('Q-fast-parallel',cal.zeros.A);
  summary.parallel=parallel;
  const shift=signed180(parallel.fit.nullAngle-baseline.fit.nullAngle);
  yield* photo('sm-plus-null',`Q 快轴平行 P：实测 A₊=${parallel.fit.nullAngle.toFixed(3)}°，相对基准 Δ₊=${shift.toFixed(3)}°。已在最低点两侧各 3° 实测核对。`);

  yield* setAngle('Q',cal.zeros.Q+90);yield wait(.5);
  yield* photo('sm-branch-flip','只把独立 Qc 的快轴转过 90°；P、X 不动，用第二个物理配置检查位移符号和分支。',compensatorView());
  yield wait(.8);yield* meterCamera();yield* settled();
  const orthogonal=yield* nullScan('Q-fast-orthogonal',cal.zeros.A);
  summary.orthogonal=orthogonal;
  const fit=inferCompensation(baseline.rows,parallel.rows,orthogonal.rows,cal.compensatorRetardance);
  if(!fit.branchConsistent)throw Error('Compensator reversal did not verify the sign/branch');
  summary.fit=fit;
  summary.method='Measured analyser extinction baseline, compensated null, and independent Q-fast-axis +90 deg reversal. Native encoder / mW least-squares null locations, with physical ±3 deg dither. Principal half-angle branch; calibrated nonideal Q correction, no private sample reads.';
  yield* photo('sm-minus-null',`Q 快轴垂直 P：A₋=${fit.minus.nullAngle.toFixed(3)}°，Δ₋=${fit.shiftMinus.toFixed(3)}°；两次位移的镜像偏差 ${fit.mirrorErrorDegrees.toFixed(3)}°。`);
  const delta=Number(fit.delta.toFixed(3));
  note('sm-result',`Q=90° 时 δ=2|Δ|；由两个实测消光位置及分支核对，主延迟 δ=${delta.toFixed(3)}°（0–180°）。已保留有限消光底，不将暗读数当理想零。`,true,6);
  yield {action:'answer',delta};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
