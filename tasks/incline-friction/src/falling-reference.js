import {referenceTools} from '../shared/bench-metrology.js';
import {scopeView,fallingTrackView,tractionBlockView,pulleyView,pulleyCalibrationView,hangerView,massView} from './traction-geometry.js';

export function createFallingPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const read=()=>readDisplay();
 function* photo(name,caption,pose=scopeView()) {
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* place(mm) {
  yield front();
  if(!renderer.controlPoint('block',view())) {
   const p=fallingTrackView();yield camera.lookAt(p.target,p.horizontal,p.vertical,p.zoom);
  }
  yield camera.hit('block','pick');
  for(let n=0;Math.abs(read().rulerMm-mm)>.15;n++) {
   if(n>7)throw Error('Manual placement did not reach the ruler');
   yield {action:'move',right:Math.max(-240,Math.min(240,mm-read().rulerMm)),down:0,lift:0,frame:'world'};
  }
  yield front();
 }
 function* mass(g){yield* turnTo('mass',g,()=>read().hangerMassG,10);}
 function* trial(g) {
  yield* place(95);yield* mass(g);yield {action:'release'};
  const before=read().rulerMm;yield wait(.12);
  return {massG:read().hangerMassG,beforeMm:before,afterMm:read().rulerMm,elapsedS:.12};
 }
 function* cursor(t){yield* turnTo('cursor',t,()=>read().cursor?.t??0,.1);return structuredClone(read().cursor);}
 function* actions() {
  note('FW-overview','同一斜面锁平；落重、轻绳和有转动惯量的测速滑轮构成耦合系统。只有等待才推进运动。',false);
  yield* photo('FW-specimen','保留原接触鞋及毫米尺；总质量包含装入的鞋。新增独立编码尺用于核对绳/滑轮是否打滑。',tractionBlockView(state));
  yield front();yield* photo('FW-pulley','水平绳段在轮缘顶端相切，四分之一圆弧后竖直下垂；光学编码器读取轮缘的真实角运动。',pulleyView());
  yield front();yield* photo('FW-calibration','读 R、I、轴承阻力矩及其界限、编码器每圈计数；这些是校准数据，不是待测摩擦系数。',pulleyCalibrationView());
  const cal=read(),M=cal.massG/1000,R=cal.radiusMm/1000,g=cal.g,I=cal.inertiaKgM2,tau=cal.bearingTorqueNm;
  if(cal.angleDeg!==0)throw Error('Track must be mechanically horizontal');
  summary.readings.push({kind:'calibration',massG:cal.massG,radiusMm:cal.radiusMm,inertiaKgM2:I,
   inertiaUncertaintyKgM2:cal.inertiaUncertaintyKgM2,bearingTorqueNm:tau,bearingBoundNm:cal.bearingBoundNm,
   countsPerRev:cal.countsPerRev,ropeMassBoundG:cal.ropeMassBoundG,g});
  let low=20,high=null;
  for(let m=20;m<=400;m+=20) {
   const r=yield* trial(m);
   if(r.afterMm-r.beforeMm>1){high=r.massG;break;}low=r.massG;
  }
  if(high===null)throw Error('No observed breakaway within calibrated masses');
  while(high-low>1) {
   const r=yield* trial(Math.floor((low+high)/2));
   if(r.afterMm-r.beforeMm>1)high=r.massG;else low=r.massG;
  }
  const still=yield* trial(low);summary.readings.push({kind:'static lower bound',...still});
  if(still.afterMm-still.beforeMm>1)throw Error('Static lower bracket failed');
  yield* photo('FW-static-low',`总悬挂质量 ${still.massG} g，释放 ${still.elapsedS.toFixed(2)} s 后，尺标 ${still.beforeMm.toFixed(1)} → ${still.afterMm.toFixed(1)} mm。`,massView());
  const moving=yield* trial(high);summary.readings.push({kind:'static upper bound',...moving});
  if(moving.afterMm-moving.beforeMm<=1)throw Error('Static upper bracket failed');
  yield* photo('FW-static-high',`相邻质量 ${moving.massG} g 已起动：${moving.beforeMm.toFixed(1)} → ${moving.afterMm.toFixed(1)} mm；每次都重新从静止释放。`,fallingTrackView());
  const mu_s=(((low+high)/2000)*g-tau/R)/(M*g),kinetic=[];
  for(let run=0;run<2;run++) {
   yield* place(95);yield* mass(Math.min(400,high+(run?90:50)));
   const m=read().hangerMassG/1000;
   yield camera.hit('clear','press');yield camera.hit('record','press');yield {action:'release'};
   for(let i=0;i<4;i++)yield wait(.1);
   yield* photo(run?'FW-running-2':'FW-running-1','在悬挂物接触地面前观察增长的轮缘速度；这不是匀速牵引。');
   yield front();for(let i=0;i<7;i++)yield wait(.1);yield camera.hit('record','press');
   if(run===0) {
    yield* photo('FW-floor','落重已接触独立接物垫；绳变松，滑块仍可惯性滑行，编码轮也可空转。这个区间不能套用耦合公式。',hangerView(state));
    yield front();
   }
   yield* photo(run?'FW-record-2':'FW-record-1','冻结实测速度—时间曲线。游标同时给出计数、位移、速度的中点时刻和绳状态。');
   const points=[];for(const t of [.15,.30,.45])points.push(yield* cursor(t));
   if(points.some(p=>p.contact!=='TAUT'||p.speedMmS===null))throw Error('Need a complete taut-string observation window');
   const [p0,p1,p2]=points;
   const a=(p2.speedMmS-p0.speedMmS)/1000/(p2.speedTime-p0.speedTime);
   const a1=(p1.speedMmS-p0.speedMmS)/1000/(p1.speedTime-p0.speedTime);
   const a2=(p2.speedMmS-p1.speedMmS)/1000/(p2.speedTime-p1.speedTime);
   const ax=(p2.xMm-2*p1.xMm+p0.xMm)/1000/(p1.t-p0.t)**2;
   const rimTravel=(p2.counts-p0.counts)*2*Math.PI*cal.radiusMm/cal.countsPerRev;
   const dx=p2.xMm-p0.xMm;
   if(a<=0||Math.abs(a1-a2)>.04||Math.abs(a-ax)>.035||Math.abs(rimTravel-dx)>.25)
    throw Error('Acceleration / independent displacement / no-slip check failed');
   kinetic.push((m*g-(M+m+I/R**2)*a-tau/R)/(M*g));
   summary.readings.push({kind:'coupled acquisition',massG:m*1000,points,accelerationMS2:a,
    linearAccelerationMS2:ax,linearTravelMm:dx,rimTravelMm:rimTravel});
   yield* photo(run?'FW-data-2':'FW-data-1',`m=${(m*1000).toFixed(0)} g；速度斜率 a≈${a.toFixed(3)} m/s²，轮缘行程 ${rimTravel.toFixed(2)} mm 与独立尺标 ${dx.toFixed(1)} mm 相符。`);
  }
  const mu_k=kinetic.reduce((s,v)=>s+v,0)/kinetic.length;
  note('FW-result',`静摩擦由相邻悬挂质量夹逼；动摩擦用 μ_k=[mg−(M+m+I/R²)a−τb/R]/Mg。两次复测给出 μ_s≈${mu_s.toFixed(3)}、μ_k≈${mu_k.toFixed(3)}。`,true,5.5);
  yield {action:'answer',mu_s,mu_k};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
