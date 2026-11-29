import {referenceTools} from '../shared/bench-metrology.js';
import {B} from './bifilar-geometry.js';
import {inertiaFromPeriod} from './bifilar-physics.js';
import {massView,controlsView,headView,specimenView,scaleView,timerView,motionView} from './bifilar-render.js';

// Author metrology controller, not an image-only agent. It reads only the same
// quantized clock, calibrated lengths/mass and 0.1-degree interpolated index that
// the operator can see. No inertia, ballast, energy or predicted period is read.
export function createBifilarPolicy(state,renderer,view,read) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 note('overview','双线竖轴周期法：直接悬挂已知总质量的 X，不做空平台相减；用两个线长交叉核验。',false);
 const hit=(id,action='press')=>camera.hit(id,action);
 function* photo(name,caption,pose){
  yield front();note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 const setLength=v=>turnTo('length',v,()=>read().lengthMm,B.lengthPitch);
 const setAngle=v=>turnTo('twist',v,()=>read().angleDeg,B.gripPitch);
 function* arrest(){yield front();if(!read().brake)yield hit('grip');}
 function* resetClock(){if(read().running)yield hit('timer:start');yield hit('timer:reset');}

 function* timeCycles(N){
  let previous=read().angleDeg,started=false,count=0,lastCrossClock=0;
  for(let actions=0;actions<900;actions++){
   const r=read(),now=r.angleDeg,falling=now<=previous;
   const crossed=previous>0&&now<=0;previous=now;
   if(crossed){
    if(!started){started=true;yield hit('timer:start');continue;}
    count++;
    if(count===N){yield hit('timer:start');return read().clockSeconds;}
    const interval=r.clockSeconds-lastCrossClock;lastCrossClock=r.clockSeconds;
    // Once a complete recurrence has actually been observed, skip part of the
    // next cycle. No hidden frequency is used. The remaining passage is sampled.
    yield wait(Math.min(2,interval*.82));continue;
   }
   yield wait(now>0&&now<1.1&&falling ? .005 : .06);
  }
  throw Error('No complete bifilar timing interval observed');
 }

 function* measurement(index,length,N){
  yield* arrest();yield* setLength(length);yield* setAngle(0);
  const geometry=read();
  yield* photo('length-'+index,'第 '+index+' 组：共同放线至 '+geometry.lengthMm.toFixed(1)+' mm；两根自由线等长，旁尺与静止接点高度相符。',controlsView());
  yield* photo('ruler-'+index,'垂直尺的零线是上接点平面；独立框架上的随动游标指示 '+geometry.lengthMm.toFixed(1)+' mm。扭动时试件会升高，不能把扭转后的垂直落差当线长。',scaleView(state));
  yield* photo('body-'+index,'X 的两条线直接接在本体 ±55 mm 刻线。总线距 110 mm，半线距 a = 0.055 m；外圈只是固定标尺，不承载。',specimenView(state));
  yield front();yield* resetClock();yield* setAngle(4);
  note('release-'+index,'夹持架给出约 4° 小角位移。松开径向制动块，无推力释放；秒表不会自动启动。');
  yield hit('grip');
  yield* photo('motion-'+index,'观察真实扭振与两线几何。只在同方向经过零线时计整周期；一次单向过零不是一个周期。',motionView(state));
  const elapsed=yield* timeCycles(N);
  yield* photo('clock-'+index,N+' 个完整周期：秒表 '+elapsed.toFixed(state.instrument.timer==='analog'?1:2)+' s。T = t / '+N+'。',timerView());
  const period=elapsed/N;
  const measurement={massKg:geometry.massKg,bodySpanMm:geometry.bodySpanMm,upperSpanMm:geometry.upperSpanMm,
   headAngleDeg:geometry.headAngleDeg,lengthMm:geometry.lengthMm,cycles:N,elapsedSeconds:elapsed,periodSeconds:period};
  measurement.inertia=inertiaFromPeriod({massKg:measurement.massKg,halfSpacingM:measurement.bodySpanMm/2000,
   lengthM:measurement.lengthMm/1000,periodS:period});
  summary.readings.push(measurement);return measurement;
 }

 function* actions(){
  yield* photo('mass','读取独立的总悬挂质量证书和当地 g。两片对称极轻指示片已计入质量，不是承载夹具。',massView());
  yield* photo('attachment-head','观察上接点的原生毫米尺：两根线由同一放线机构调整，位置可作对称微调。',headView());
  yield* photo('initial-alignment','检查上端总线距与方位读数，不能假设出厂摆放已与本体接点对齐。',controlsView());
  yield* arrest();
  yield* turnTo('span',read().bodySpanMm,()=>read().upperSpanMm,B.spanPitch);
  yield* turnTo('azimuth',0,()=>read().headAngleDeg,B.headAnglePitch);
  yield* setAngle(0);
  yield* photo('parallel-head','上端总线距调至 110.0 mm，方位调至 0°；本体回零时上下接点对正，两线平行。',headView());
  const N=state.instrument.timer==='analog'?16:10;
  const one=yield* measurement(1,500,N);
  const two=yield* measurement(2,700,N);
  const I=(one.inertia+two.inertia)/2;
  summary.consistency={periodSquaredOverLength:[one.periodSeconds**2/(one.lengthMm/1000),two.periodSeconds**2/(two.lengthMm/1000)]};
  note('result','平行双线小角式 I = M g a² T² / (4π² L)。两线长结果分别为 '+one.inertia.toFixed(7)+' 与 '+two.inertia.toFixed(7)+' kg·m²；平均 '+I.toFixed(7)+' kg·m²。极轻指示片的惯量低于本题分辨率。',true,7);
  yield {action:'answer',I:Number(I.toFixed(7))};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
