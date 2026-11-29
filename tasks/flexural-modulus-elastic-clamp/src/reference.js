import {referenceTools} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {specimenView, dimensionView, sourceView, receiverView, constantsView, cuffView, thicknessMicrometerView} from './render.js';
import {readThicknessImage} from './thickness-image-reading.js';

export function createPolicy(state, renderer, view, readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 // All numerical observations below are exactly the quantized instrument displays.
 // state is used by referenceTools for chapter indexing, and by views for the form.
 const read=()=>readDisplay();
 const mechanicalH=state.thicknessReadout==='micrometer';let hPixels=null;
 const setFrequency=(f,id='coarse')=>turnTo(id,Math.round(f*10)/10,
  ()=>read().frequencyHz,id==='fine'?G.frequency.finePitch:G.frequency.coarsePitch);
 function* photo(name,caption,pose) {
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* sample(f,id='coarse') {
  yield* setFrequency(f,id);
  yield wait(3);
  const r=read();
  if(!r.power || r.measuring || r.overload || !Number.isFinite(r.amplitudeUM))
   throw Error('Need an unclamped beam and an in-range pickup');
  const point={frequencyHz:r.frequencyHz,amplitudeUM:r.amplitudeUM};
  summary.readings.push(point);
  return point;
 }
 function* scan(lo,hi,step,id) {
  yield* setFrequency(lo); // Large return uses the coarse shaft, not the fine shaft.
  let best=null;
  for(let i=0;i<=Math.round((hi-lo)/step);i++) {
   const m=yield* sample(lo+i*step,id);
   if(!best || m.amplitudeUM>best.amplitudeUM) best=m;
  }
  return best;
 }
 function* actions() {
  note('overview','自由梁弯曲共振：先测几何尺寸和质量，再用振幅峰确定动态杨氏模量。',false);
  // Look down before focusing the rear plaque; do not focus through the beam.
  yield {action:'look',horizontal:-12,vertical:31};
  yield* photo('constants','读取铭牌上的柔线悬挂示意、自由端与非接触驱动/拾振规格；自由梁根、节点位置和反演公式列在操作指南中。',constantsView());
  yield front();
  yield* photo('specimen','观察矩形试件、柔线悬挂、气隙声激励和非接触拾振头。',specimenView(state));
  yield front();
  if(!read().power) yield camera.hit('power','press');
  if(!read().measuring) yield camera.hit('measure','press');
  for(const id of ['length','width','thickness']) yield camera.hit(id,'turn',-20);
  const observed=read();
  // In the opt-in branch the digital h property is never selected or consulted.
  const d=mechanicalH?{lengthMM:observed.lengthMM,widthMM:observed.widthMM,contact:observed.contact}:observed;
  if(!Object.values(d.contact).every(Boolean)) throw Error('Dimension jaws did not reach contact');
  if(mechanicalH) {
   yield front();
   const pose=thicknessMicrometerView({variant:state.variant},d);
   yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,8);
   note('thickness-micrometer','h 实际接触：读取固定套筒的 0.5 mm 刻线和旋转微分筒的 50 格；每格 0.01 mm，无数字 h 读数。');
   yield {action:'look',zoom:pose.zoom/8};
   hPixels=readThicknessImage(renderer.captureNativePixels());
   d.thicknessMM=hPixels.reading_mm;
   summary.readings.push({kind:'h-native-pixels',...hPixels});
   summary.chapters.at(-1).caption=`h 接触读数：套筒 ${hPixels.sleeve_mm.toFixed(1)} mm，微分筒 ${hPixels.thimble_divisions.toFixed(2)} 格，得到 ${hPixels.reading_mm.toFixed(2)} mm。原生图像每 0.01 mm 格约 ${hPixels.pixels_per_division.toFixed(2)} 像素；保守读数界限 ±${hPixels.thickness_error_bound_mm.toFixed(4)} mm。`;
   yield front();
   yield* photo('thickness-contact','机械 h 头的等长丝杆连接上接触面；下砧位于有保持唇的导轨中。此时上下接触夹住静止梁，原 h 服务互锁已释放。',
    {target:[pose.target[0],pose.target[1]+6,pose.target[2]-16],horizontal:14,vertical:40,zoom:6});
   yield front();
  }
  summary.readings.push({lengthMM:d.lengthMM,widthMM:d.widthMM,thicknessMM:d.thicknessMM});
  yield* photo('dimensions',mechanicalH?
   `接触指示点亮：数字长 ${d.lengthMM.toFixed(1)} mm、宽 ${d.widthMM.toFixed(2)} mm；h 的数值已从独立机械微分筒读取。`:
   `接触指示点亮：长 ${d.lengthMM.toFixed(1)} mm，宽 ${d.widthMM.toFixed(2)} mm，厚 ${d.thicknessMM.toFixed(2)} mm。`,dimensionView(state));
  yield front();
  const locks=read().supportLocks;
  if(locks.left||locks.right) {
   summary.readings.push({supportLocks:{...locks}});
   for(const side of ['left','right']) if(read().supportLocks[side]) yield camera.hit(side+'Lock','press');
   summary.readings.push({supportLocks:{...read().supportLocks}});
   yield* photo('cuffs','两抱箍已独立释放；图示近端手柄为 OPEN，上下触轮各退让 4 mm，柔线仍承载。h 服务接触先夹住静止梁，才允许切换手柄。',cuffView(state));
   yield front();
  }
  for(const [id,fraction] of [['left',.2241575],['right',.7758425]]) {
   const target=Math.round(fraction*d.lengthMM*10)/10;
   yield* turnTo(id,target,()=>read()[id+'MM'],G.support.pitch);
  }
  yield* turnTo('gap',1,()=>read().gapMM,G.gap.pitch);
  yield* photo('supports','按操作指南将两根悬线移到距左端 0.22416L 和 0.77584L；两滑架有限位，不能相撞。',specimenView(state));
  yield front();
  yield camera.hit('measure','press');
  yield wait(3);
  const mass=read();
  if(!mass.massStable) throw Error('Wait for the load cells to settle');
  summary.readings.push({massG:mass.massG,leftMM:mass.leftMM,rightMM:mass.rightMM});
  yield* photo('mass',`释放全部夹爪，在柔线称量通道读取质量 ${mass.massG.toFixed(2)} g。`,dimensionView(state));
  yield front();
  if(read().excitation!=='centre') yield camera.hit('excitation','press');
  yield* turnTo('drive',1,()=>read().drive,G.drive.pitch);
  yield* photo('sweep','选中点声激励以抑制第二弯曲模态；逐点扫频，每点等待 3 秒，只比较屏幕振幅。',sourceView(state));
  yield front();
  const coarse=yield* scan(70,450,10,'coarse');
  const refined=yield* scan(coarse.frequencyHz-10,coarse.frequencyHz+10,1,'fine');
  const peak=yield* scan(refined.frequencyHz-1,refined.frequencyHz+1,.2,'fine');
  yield* sample(peak.frequencyHz);
  yield* photo('fine',`细调后峰值频率 ${peak.frequencyHz.toFixed(1)} Hz，拾振位移峰值 ${peak.amplitudeUM.toFixed(3)} μm；梁的形变没有视觉放大。`,receiverView(state));
  yield front();
  if(hPixels) {
   const dm=G.massResolutionG/2/mass.massG,dL=G.jaws.length.resolution/2/d.lengthMM,
    db=G.jaws.width.resolution/2/d.widthMM,dh=hPixels.thickness_error_bound_mm/d.thicknessMM,
    df=(.2/2+G.frequency.resolution/2)/peak.frequencyHz;
   const high=(1+dm)*(1+dL)**3*(1+df)**2/((1-db)*(1-dh)**3);
   const low=(1-dm)*(1-dL)**3*(1-df)**2/((1+db)*(1+dh)**3);
   const bound=Math.max(high-1,1-low);
   summary.readings.push({kind:'public-readout-error-bound',thickness_mm:d.thicknessMM,
    pixels_per_division:hPixels.pixels_per_division,thickness_error_bound_mm:hPixels.thickness_error_bound_mm,
    modulus_relative_readout_bound:bound,original_relative_criterion:G.modulusTolerance,
    scope:'Readout quantization, fine-scan spacing and native scale localization; unchanged mechanical-model approximations excluded'});
   if(!(bound<G.modulusTolerance)) throw Error('Observed micrometer image cannot support the original modulus criterion');
  }
  const L=d.lengthMM*1e-3,b=d.widthMM*1e-3,h=d.thicknessMM*1e-3,m=mass.massG*1e-3;
  const modulus=48*Math.PI**2*m*L**3*peak.frequencyHz**2
   /(4.730040744862704**4*b*h**3)/1e9;
  note('result',`由自由梁一阶根 4.73004 和实测尺寸、质量、频率，得到动态杨氏模量约 ${modulus.toFixed(2)} GPa。`,true,6);
  yield {action:'answer',modulus};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
