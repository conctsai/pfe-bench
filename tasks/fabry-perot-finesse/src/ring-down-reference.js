import {referenceTools} from '../shared/bench-metrology.js';
import {RD,rdScopeView,rdOpticsView,rdLengthView,rdControlsView} from './ring-down-geometry.js';

// Observations are front-panel ADC digits and integer raster positions only.
// No import of the optical model, loss coefficients, seed, lifetime or oracle.
export function createRingDownPolicy(state,renderer,view,read){
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const ranges={tune:RD.tune,traverse:RD.traverse,cursor:RD.cursor,timebase:RD.timebase,trigger:RD.trigger};
 const value=id=>{const r=read();return ({tune:r.tuneV,traverse:r.traverseSetMm,cursor:r.cursor.tUs,timebase:r.timebaseIndex,trigger:r.triggerV})[id];};
 const snap=(id,v)=>{const g=ranges[id];return Math.round(Math.max(g.min,Math.min(g.max,v))/g.quantum)*g.quantum;};
 const set=(id,v)=>turnTo(id,snap(id,v),()=>value(id),ranges[id].pitch);
 function* photo(name,caption,pose=rdScopeView()){
  yield front();note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* traverseTo(mm){
  const target=snap('traverse',mm),distance=Math.abs(target-read().encoderMm);
  yield* set('traverse',target);yield wait(distance/RD.traverse.speedMmS+.08);
 }
 function* fiducial(name){
  const mark=read().lengthImage.marks.find(m=>m.name===name);
  yield* traverseTo(mark.column/RD.ruler.width*RD.ruler.spanMm);
  const near=read().lengthImage.reticle;
  if(near?.name!==name)throw Error('The mirror fiducial is not in the travelling microscope');
  yield* traverseTo(read().encoderMm+near.offsetPixels/RD.ruler.reticlePxPerMm);
  const r=read();if(r.lengthImage.reticle?.name!==name||Math.abs(r.lengthImage.reticle.offsetPixels)>3)throw Error('Fiducial coincidence not resolved');
  const reading={kind:'fiducial',name,encoderMm:r.encoderMm,reticlePixelOffset:r.lengthImage.reticle.offsetPixels};
  summary.readings.push(reading);return reading.encoderMm;
 }
 function* tuneTrial(v){
  yield* set('tune',v);yield wait(.30);
  const r=read();summary.readings.push({kind:'manualTuningTrial',biasV:r.tuneV,volts:r.liveV});
  return {v:r.tuneV,volts:r.liveV};
 }
 function* cursor(t){yield* set('cursor',t);return {...read().cursor};}
 function* actions(){
  note('rd-overview','腔衰荡：分别测反射面间距与光强指数衰减。没有扫描峰宽、自动寻峰或寿命读数。',false);
  yield* photo('rd-optics','1064 nm 单模光注入约半米稳定球面镜腔。双电光开关、InGaAs 接收器与储存示波器构成时域仪器；红线仅示意不可见的红外模场。',rdOpticsView());
  yield front();const x1=yield* fiducial('M1');
  yield* photo('rd-length-m1','移动非接触显微读头，使 M1 刻线与十字线重合；编码器 x₁ = '+x1.toFixed(1)+' mm。',rdLengthView());
  yield front();const x2=yield* fiducial('M2'),lengthMm=x2-x1;
  const rtUs=2*RD.n*lengthMm/RD.cMmUs,fsrMHz=1/rtUs;
  summary.readings.push({kind:'lengthCalibration',lengthMm,refractiveIndex:RD.n,fsrMHz});
  yield* photo('rd-length-m2','M2 重合时 x₂ = '+x2.toFixed(1)+' mm；L = '+lengthMm.toFixed(1)+' mm。由 c/(2nL) 得独立 FSR ≈ '+fsrMHz.toFixed(2)+' MHz，不从未知涂层估计。',rdLengthView());
  yield front();if(read().driveOn)yield camera.hit('drive','press');yield wait(.2);
  const dark=read().liveV;summary.readings.push({kind:'baseline',volts:dark});
  yield* photo('rd-baseline','驱动关闭并等待充分衰减，测到基线 '+dark.toFixed(3)+' V；60 dB 残余注入低于 1 mV 分辨率。',rdControlsView());
  yield front();yield camera.hit('drive','press');yield wait(.30);
  yield* photo('rd-injection','开启驱动后尚未寻优。旋钮只显示精细驱动电压；观察实际 PD 电压逐点手动调腔，不使用预置共振位置。',rdControlsView());
  yield front();let best={v:read().tuneV,volts:read().liveV};
  for(let i=0;i<=20;i++){
   const trial=yield* tuneTrial(RD.tune.min+i*(RD.tune.max-RD.tune.min)/20);
   if(trial.volts>best.volts)best=trial;
  }
  for(const step of [.02,.005,.001]){
   const center=best.v;
   for(const offset of [-2,-1,0,1,2]){const trial=yield* tuneTrial(center+offset*step);if(trial.volts>best.volts)best=trial;}
  }
  yield* set('tune',best.v);yield wait(.30);
  summary.readings.push({kind:'resonantInjection',biasV:read().tuneV,volts:read().liveV});
  yield* photo('rd-tuned','比较稳态透射电压完成手动寻峰：偏压 '+read().tuneV.toFixed(3)+' V，PD '+read().liveV.toFixed(3)+' V。腔场由耦合注入建立，不由按钮设定能量。',rdControlsView());
  yield front();yield* set('timebase',0);yield* set('trigger',.5);
  yield camera.hit('arm','press');yield wait(.001);
  yield* photo('rd-armed','先 ARM；示波器现在只等待 CH2 的真实下降沿，没有波形，更不会自行关断激光。时基 0.25 µs/div。');
  yield front();yield camera.hit('drive','press');yield wait(.000000020);
  yield* photo('rd-trigger','关断命令后仅推进 20 ns 物理时间。CH2 越过 0.50 V 才触发；接收器与腔内场仍有有限响应，采集正在进行。');
  yield front();yield wait(.000005);const edge=yield* cursor(.03);
  summary.readings.push({kind:'switchTransient',...edge});
  yield* photo('rd-switch','保存的快时基记录：EOM 场时间常数 20 ns，CH1 接收器时间常数约 16 ns。最初的弯曲不能当作纯指数寿命；CH2 是关断监测，不是腔内光强。');
  // A second physical buildup and extinction, with a longer calibrated timebase.
  yield front();yield camera.hit('drive','press');yield wait(.0001);yield* set('timebase',3);
  yield camera.hit('arm','press');yield wait(.001);yield camera.hit('drive','press');yield wait(.000050);
  yield* photo('rd-stored','重新注入、ARM、关断后保存长时基记录：2.00 µs/div、20 ns/sample。黄色是透射光强对应的电压，蓝色是有限关断；以后移动游标或等待均不改写记录。');
  const points=[];
  yield front();
  for(const t of [.4,.9,1.4,1.9,2.4,2.9,3.4]){
   const p=yield* cursor(t);if(p.volts===null||p.volts-dark<.020)throw Error('Stored decay has insufficient measured signal');
   points.push(p);summary.readings.push({kind:'decayCursor',...p,baselineV:dark});
   if(points.length===1){yield* photo('rd-tail-start','避开开关及探测器瞬态，从 t₁ = '+p.tUs.toFixed(2)+' µs、U₁ = '+p.volts.toFixed(3)+' V 起读取尾段；减去实测暗基线。');yield front();}
  }
  const n=points.length,mt=points.reduce((s,p)=>s+p.tUs,0)/n,my=points.reduce((s,p)=>s+Math.log(p.volts-dark),0)/n;
  const slope=points.reduce((s,p)=>s+(p.tUs-mt)*(Math.log(p.volts-dark)-my),0)/points.reduce((s,p)=>s+(p.tUs-mt)**2,0);
  const tauI=-1/slope,exact=Math.PI/(2*Math.asin(Math.sinh(rtUs/(4*tauI)))),finesse=Math.round(exact);
  summary.readings.push({kind:'logIntensityFit',points:n,tauIntensityUs:tauI,roundTripUs:rtUs,fsrMHz,finesse});
  yield* photo('rd-tail-end','末点 t = '+points.at(-1).tUs.toFixed(2)+' µs、U = '+points.at(-1).volts.toFixed(3)+' V。七个公开游标读数拟合 ln(U−U暗)，强度寿命 τI ≈ '+tauI.toFixed(3)+' µs；场幅寿命是 2τI。');
  note('rd-result','FSR ≈ '+fsrMHz.toFixed(2)+' MHz；F = π/[2 asin(sinh(T往返/(4τI)))] ≈ '+finesse+'（无量纲）。高精细度时约为 2π·FSR·τI；已按实际 Airy 半高宽作有限精细度修正。',true,7);
  yield {action:'answer',finesse};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
