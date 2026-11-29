import {referenceTools} from '../shared/bench-metrology.js';
import {referenceAccess} from './reference-access.js';
import {A} from './air-geometry.js';
// Exact digits engraved on the calibration plate, not a hidden total gas volume.
const SIDE_AREA_MM2=1.76715;
const nominalGasML=(x,syringe)=>syringe+.0300+SIDE_AREA_MM2*(260-x)/1000;
import {airViews as V} from './air-render.js';

export function createAirPolicy(rawState,rawRenderer,view,readDisplay) {
 const {state,renderer,read}=referenceAccess(rawState,rawRenderer,readDisplay,'air');
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 function* photo(name,caption,pose) {
  yield front();note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* press(id){yield front();yield camera.hit(id,'press');}
 function* until(predicate,seconds=3,limit=40) {
  for(let i=0;!predicate(read());i++){if(i>=limit)throw Error('Public readings did not settle');yield wait(seconds);}
 }
 function usable(r) {
  if(r.mode!=='run'||r.remainingML<.1||r.endGuard||r.ventOpen||r.forceLimit)throw Error('Unusable pump/air configuration');
 }
 function* settled() {
  yield wait(12);let old=read(),stable=0;
  for(let i=0;stable<2;i++) {
   if(i>24)throw Error('Meniscus is still drifting');yield wait(4);
   const r=read();usable(r);stable=Math.abs(r.xMM-old.xMM)<.101?stable+1:0;old=r;
  }
 }
 function baseline() {
  const r=read();
  return {x0MM:r.xMM,gasSyringeML:r.gasML,atmospherePa:r.barometerKPa*1000,
   air0ML:nominalGasML(r.xMM,r.gasML)};
 }
 const reduction=(r0,r1,b)=>{
  const x=(r0.xMM+r1.xMM)/2,airML=nominalGasML(x,b.gasSyringeML);
  const flowM3S=(r1.deliveredML-r0.deliveredML)/(r1.clockS-r0.clockS)*1e-6;
  const displacedML=SIDE_AREA_MM2*(x-b.x0MM)/1000;
  return {...b,xBeforeMM:r0.xMM,xAfterMM:r1.xMM,airML,nominalInitialML:b.air0ML,nominalRemainingML:airML,displacedML,
   deliveredBeforeML:r0.deliveredML,deliveredAfterML:r1.deliveredML,timeBeforeS:r0.clockS,timeAfterS:r1.clockS,
   flowM3S,bPaS:b.atmospherePa*displacedML/(flowM3S*1e6)};
 };
 function* point(prefix,b) {
  yield* settled();const before=read();usable(before);
  yield* photo(`${prefix}-dose-start`,`记录泵编码器起点：${before.deliveredML.toFixed(4)} mL，${before.clockS.toFixed(1)} s；流率不能只取 SET`,V.delivery());
  yield wait(10);const after=read();usable(after);
  if(Math.abs(after.xMM-before.xMM)>.101)throw Error('Moving air interface still stores liquid: wait longer');
  const p=reduction(before,after,b);summary.readings.push(p);
  yield* photo(`${prefix}-ruler`,`弯月面 ${after.xMM.toFixed(1)} mm：液体与空气的实际分界；此位置对应上方的原生毫米标尺`,V.meniscus());
  yield* photo(`${prefix}-position`,`读原始界面坐标 x = ${after.xMM.toFixed(1)} mm；相对静态位置 ${b.x0MM.toFixed(1)} mm 的位移反映空气压缩`,V.reader());
  yield* photo(`${prefix}-dose-end`,`终点 ${after.deliveredML.toFixed(4)} mL，${after.clockS.toFixed(1)} s；本段实测 Q = ${(p.flowM3S*1e6).toFixed(4)} mL/s`,V.delivery());
  return p;
 }
 function* actions() {
  note('air-overview','定流量空气体积法：液泵—Y 接头—大气出口；注射活塞改变连通气体中的已标定容积',false);
  yield* photo('air-circuit','沿真实流路辨认三段管：入口、出口毛细管、通往封闭气体的透明侧臂；不是压差计加集液计',V.circuit());
  yield* photo('air-certificate','读取内半径、有效长度、侧管截面积与原连接件体积标定；这是几何标定，不是压差显示',V.certificate());
  yield* photo('air-connection','沿封气端查看实际连通气路；没有标刻度的空间也能储存气体，不等于零体积',V.connection());
  summary.readings.push({outletRadiusMM:A.outlet.radiusMM,effectiveLengthMM:A.outlet.lengthMM,
   sideAreaMM2:SIDE_AREA_MM2,sideLengthMM:A.side.lengthMM,deadGasML:A.gas.deadML,
   radiusUncertaintyMM:A.outlet.radiusUncertaintyMM,deadUncertaintyML:A.gas.deadUncertaintyML});
  // Recovery uses the same public switches as the human viewer.
  if(read().mode==='run')yield* press('run');
  if(read().mode==='refill')yield* press('refill');
  yield wait(3);
  if(!read().ventOpen)yield* press('vent');
  yield front();yield* turnTo('gas',.250,()=>read().gasSetML,A.gas.perTurnML);
  yield* until(r=>!r.gasMoving,1);yield wait(3);
  if(read().remainingML<9) {yield* press('refill');yield* until(r=>r.mode!=='refill',5);}
  yield* press('zero');
  yield* photo('air-ambient',`大气端独立气压计：${read().barometerKPa.toFixed(2)} kPa；温度 ${read().temperatureC.toFixed(1)} °C。它没有连接 Y 接头`,V.barometer());
  yield* photo('air-fixed-gas','先通气定参考态，再锁住气体活塞；气体注射器编码体积为 0.250 mL',V.gasControls());
  yield* press('vent');const b=baseline();summary.readings.push({baseline:b});
  yield* photo('air-zero',`封气时静态 x₀ = ${b.x0MM.toFixed(1)} mm；可见标定容积不一定等于全部连通空气容积，此刻气体已与大气平衡`,V.meniscus());
  const points=[];
  for(const [i,rate] of [1.2,2.4,3.6].entries()) {
   yield front();yield* turnTo('rate',rate,()=>read().rateMLMin,A.pump.perTurnMLMin);
   if(read().mode!=='run')yield* press('run');
   if(i===0) {
    yield wait(1);
    yield* photo('air-transient','启动后活塞有限加速，界面仍移动；部分泵送液体正在压缩空气，此时出口流量不等于泵流量',V.meniscus());
   }
   points.push(yield* point(`air-rate${i+1}`,b));
  }
  const steadyX=read().xMM;
  yield* press('run');yield wait(1);const tail1=read();
  yield* photo('air-stop-early','停泵不是停流：电机减速，受压空气仍推动液体经过出口，弯月面开始退回',V.meniscus());
  yield wait(4);const tail5=read();
  yield* photo('air-residual-discharge',`停泵后界面由 ${steadyX.toFixed(1)} mm 退到 ${tail5.xMM.toFixed(1)} mm；气体压强随残余排液减小`,V.reader());
  yield* until(r=>Math.abs(r.xMM-b.x0MM)<.101,4);
  summary.readings.push({stoppedSteadyXMM:steadyX,afterStop1sMM:tail1.xMM,afterStop5sMM:tail5.xMM,returnedXMM:read().xMM});
  yield* photo('air-return-zero','静止界面回到参考位置，复核封气无漏气、出口通大气；清表从未复原液面',V.meniscus());
  // A second *fixed* gas volume checks the displacement/volume calibration.
  yield* press('vent');yield front();yield* turnTo('gas',.550,()=>read().gasSetML,A.gas.perTurnML);
  yield wait(1);
  yield* photo('air-gas-motion','通气解锁后第二个活塞以有限速度退移；改变的是可见气体容积，不是未知黏度',V.gas());
  yield* until(r=>!r.gasMoving,1);yield wait(3);yield* press('vent');const b2=baseline();
  summary.readings.push({secondBaseline:b2});
  yield* photo('air-gas-calibration','固定空气注射器改为 0.550 mL，重新封气记录参考位置；在共同实测流率下改变独立的气体几何量',V.gasControls());
  yield front();yield* turnTo('rate',3.6,()=>read().rateMLMin,A.pump.perTurnMLMin);yield* press('run');
  const check=yield* point('air-volume-check',b2);
  const values=[...points,check];
  // b = P0*w/Q = R*(z + U), z = V_nominal - w. A single point cannot
  // distinguish R (hence viscosity) from unmarked connected space U. Fit both
  // from independently different visible geometries/flows, including U=0.
  const meanZ=values.reduce((s,p)=>s+p.nominalRemainingML,0)/values.length;
  const meanB=values.reduce((s,p)=>s+p.bPaS,0)/values.length;
  const span=Math.max(...values.map(p=>p.nominalRemainingML))-Math.min(...values.map(p=>p.nominalRemainingML));
  if(span<.15)throw Error('Visible air-volume points are ill-conditioned');
  const resistance=values.reduce((s,p)=>s+(p.nominalRemainingML-meanZ)*(p.bPaS-meanB),0)
   /values.reduce((s,p)=>s+(p.nominalRemainingML-meanZ)**2,0);
  if(!(resistance>0))throw Error('Unresolved positive hydraulic resistance');
  const fittedSpace=meanB/resistance-meanZ;
  // The zero-volume limit is tested by the data, NEVER by configuration. If the
  // intercept is within propagated native resolution, use the simpler nested
  // model; this avoids a negative physical volume due solely to 0.1 mm rounding.
  const dxML=SIDE_AREA_MM2*.1/1000;
  const minQ=Math.min(...values.map(p=>p.flowM3S*1e6));
  const spaceResolution=2*(Math.max(...values.map(p=>p.atmospherePa))*dxML/(minQ*resistance)+.001+meanZ*(.001+dxML)/span);
  if(fittedSpace < -spaceResolution)throw Error('Negative inferred storage beyond native uncertainty');
  const unmarkedSpace=Math.abs(fittedSpace)<=spaceResolution?0:fittedSpace;
  for(const p of values) {
   p.air0ML=p.nominalInitialML+unmarkedSpace;p.airML=p.nominalRemainingML+unmarkedSpace;
   p.pressurePa=p.atmospherePa*(p.air0ML/p.airML-1);
   p.viscosityEstimate=Math.PI*(A.outlet.radiusMM/1000)**4*p.pressurePa/(8*(A.outlet.lengthMM/1000)*p.flowM3S);
  }
  summary.readings.push({fittedResistancePaSPerML:resistance,fittedUnmarkedSpaceML:fittedSpace,
   resolvedUnmarkedSpaceML:unmarkedSpace,spaceResolutionML:spaceResolution,independentZSpanML:span});
  const slope=values.reduce((sum,p)=>sum+p.flowM3S*p.pressurePa,0)/values.reduce((sum,p)=>sum+p.flowM3S**2,0);
  const viscosity=Math.PI*(A.outlet.radiusMM/1000)**4*slope/(8*(A.outlet.lengthMM/1000));
  const spread=Math.max(...values.map(p=>Math.abs(p.viscosityEstimate/viscosity-1)));
  if(spread>.025)throw Error('Public multi-rate / gas-volume comparison is inconsistent');
  // This is ONLY the listed r/L/pump calibration contribution. It is not a
  // total standard uncertainty for a nuisance-volume fit. Native-resolution
  // perturbations and their conditioning are checked independently in tests.
  const listedCalibrationRSS=Math.hypot(4*A.outlet.radiusUncertaintyMM/A.outlet.radiusMM,
   A.outlet.lengthUncertaintyMM/A.outlet.lengthMM,.003);
  summary.readings.push({slopePaSPerM3:slope,maxRelativeSpread:spread,listedCalibrationRelativeRSS:listedCalibrationRSS,
   uncertaintyScope:'r, L and pump calibration only; excludes two-parameter native-resolution amplification'});
  yield* photo('air-reduction','令 w=A(x−x₀)、z=V标定−w、b=P₀w/Q；跨独立条件拟合 b 对 z 的斜率，求液阻再换算 μ，不预设未标定气室容积',V.certificate());
  yield* photo('air-uncertainty',`多条件位置读数已用于气体容积校准；仅 r、L、泵的标定均方根贡献约 ${(100*listedCalibrationRSS).toFixed(1)}%，不含双参数拟合的分辨率放大`,V.reader());
  yield* press('run');yield wait(3);
  note('air-result',`测得液体黏度 ${viscosity.toFixed(6)} Pa·s；仍采用原任务的 4% 相对容限。停泵后残余排液继续`,true,6);
  yield {action:'answer',viscosity};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
