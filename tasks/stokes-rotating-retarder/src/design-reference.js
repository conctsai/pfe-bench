import {referenceTools} from '../shared/bench-metrology.js';
import {G,monitorView,calibrationView,headView} from './design-geometry.js';
import {inferNativeStokes} from './design-metrology.js';

export function createRotatingReference(state,renderer,view,readNative) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const read=()=>{
  const r=readNative();
  if(!('encoder' in r))throw Error('CCD panel must be visibly readable before acquisition');
  return r;
 };
 function frame(){
  const f=read().frame;
  if(!f||f.overload)throw Error('Need a completed, unsaturated CCD frame');
  // Only values actually printed on the current frame display. In particular,
  // no integrated mean angle, ADC sum, private time trace or source state.
  const {endAngle,travel,exposure,rateOpen,rateClose,code,mode,u,v,temperature,overload}=f;
  return {endAngle,travel,exposure,rateOpen,rateClose,code,mode,u,v,temperature,overload};
 }
 function* photo(name,caption,pose=monitorView()){
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 note('rr-overview','固定 A、旋转 D/Q 叠层与瞳面 CCD；控制器给出原生角度、DN 编码与帧温度。',false,4);
 function* actions(){
  yield* photo('rr-calibration','标定牌列出 Q/D/A、对数读出定标、光源温度系数及快门/编码器规格。',calibrationView());
  const calibration=readNative().calibration;
  if(!calibration)throw Error('Calibration plaque must be visibly readable');
  summary.calibration=calibration;
  yield front();
  yield* photo('rr-setup','控制器近景：瞳面触控探针、PEAK、LIVE 编码器和 SET 需求均可见。');
  // A manual native cell selection. The calibrated response uses the u/v
  // subsequently printed by the instrument, not this helper's geometry.
  yield camera.hit('probe:20:23','press');
  if(read().running)yield camera.hit('motor','press');
  if(read().power)yield camera.hit('power','press');
  yield* turnTo('speed',1500,()=>read().speed,G.speedPitch);
  yield* turnTo('exposure',.020,()=>read().exposure,G.exposurePitch);
  const difference=((-read().jog+540)%360)-180;
  if(Math.abs(difference)>1e-6)yield camera.hit('jog','turn',difference/G.jogPitch);
  // Demand is not the achieved angle. HOLD must physically settle.
  for(let k=0;k<16;k++){
   yield wait(2);
   const r=read(),error=((r.encoder+540)%360)-180;
   if(Math.abs(error)<.03&&Math.abs(r.omega)<.02)break;
   if(k===15)throw Error('Spindle did not settle');
  }
  yield camera.hit('record','press');
  const darkFrame=frame();
  summary.dark=darkFrame;
  yield* photo('rr-dark',`光源 OFF；20 ms 暗场，所选像素 ${darkFrame.code} DN；CCD 坐标 (${darkFrame.u.toFixed(3)}, ${darkFrame.v.toFixed(3)}) mm。`);
  yield camera.hit('clear','press');
  yield camera.hit('power','press');yield camera.hit('motor','press');
  for(let k=0;k<8;k++){
   yield wait(2);
   const r=read(),f=frame();
   if(Math.abs(f.rateOpen-f.rateClose)<=.1&&Math.abs(r.omega-r.speed)<=.05)break;
   if(k===7)throw Error('Spindle did not reach steady speed');
  }
  yield front();
  yield* photo('rr-rotor','同一转子上的 Q 金色快轴、D 青色透射轴及白色角度指标；固定 A 的定位和螺钉可见。',headView());
  yield front();
  yield* photo('rr-live','CLOSE 是该帧关闸角；FRAME 行给出同一曝光的行程和转速，LIVE 行是当前编码器。');
  const rows=[];
  // 50 ms is deliberately not a full-period strobe at 1500 deg/s. Sampling
  // does not require a wall-clock reaction; only public wait advances time.
  for(let k=0;k<24;k++){
   yield wait(.05);yield camera.hit('record','press');
   const row=frame();rows.push(row);summary.readings.push(row);
   if(k===3)note('rr-observation-2',`第 4 个存储读数：CLOSE ${row.endAngle.toFixed(2)}°，PIXEL ${row.code} DN；曝光行程 ${row.travel.toFixed(2)}°，Th ${row.temperature.toFixed(1)}°C。`,false);
   if(k===23)note('rr-observation-4',`第 24 个存储读数：CLOSE ${row.endAngle.toFixed(2)}°，PIXEL ${row.code} DN，Th ${row.temperature.toFixed(1)}°C。曲线横轴为完整 360° 关闸角。`,false);
  }
  const fit=inferNativeStokes(rows,summary.calibration,darkFrame);
  summary.fit=fit;
  summary.method='Manually select a visible CCD cell and read its calibrated u/v; decode native DN/exposure/dark/Th; integrate the calibrated graded D/Q/A response over this cell and actual angular travel; solve four source Stokes combinations and normalize.';
  yield camera.hit('motor','press');yield wait(2);yield wait(2);
  yield* photo('rr-harmonics','HOLD 停稳；图线保留 24 个已存帧，右侧列表显示最近 6 帧的关闸角与所选像素 DN。');
  const [s1,s2,s3]=fit.normalized.map(x=>Number(x.toFixed(5)));
  note('rr-result','原生数据仍保留在 CCD 控制器；归一化 Stokes 的计算与最终提交在仪器之外完成。',true,6);
  yield {action:'answer',s1,s2,s3};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
