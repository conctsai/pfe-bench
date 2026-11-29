import {referenceTools} from '../shared/bench-metrology.js';
import {referenceAccess} from './reference-access.js';
import {E} from './efflux-geometry.js';
import {MARKED_ML} from './efflux-physics.js';
import {effluxViews as V} from './efflux-render.js';

export function createEffluxPolicy(rawState,rawRenderer,view,readDisplay) {
 const access=referenceAccess(rawState,rawRenderer,readDisplay,'efflux');
 const {state,renderer}=access,read=access.read,glass=access.glass;
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const true20=r=>glass().temperatureC===20&&!glass().offScale&&r.stable&&Math.abs(r.liquidC-r.bathC)<=.1;
 function* photo(name,caption,pose) {
  yield front();note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* press(id){yield front();yield camera.hit(id,'press');}
 function* until(predicate,seconds=2,limit=180) {
  for(let i=0;!predicate(read());i++) {
   if(i>=limit)throw Error('Observable preparation/gate did not complete');
   yield wait(seconds);
  }
 }
 function* load(fluid) {
  yield* press('reset');yield* press(fluid==='reference'?'load-ref':'load-sample');
  yield wait(2);
  yield* photo(`${fluid}-load`,fluid==='reference'?'装入参考液：定量泵正在充液；LOAD 不会开始流时计量':'回收上一份液体，再装入 X；换液不是开始计时',V.load());
  yield* until(r=>r.mode==='loaded'&&r.charged&&r.cellFull);
  if(read().fluid!==fluid)throw Error('Wrong liquid loaded');
  yield* until(r=>r.stable&&Math.abs(r.liquidC-r.bathC)<=.1,5);
 }
 function* calibrateTemperature() {
  // The only independent temperature here is a visible 0.2 °C division. No
  // bias, alpha or unquantized thermal state is available to this policy.
  for(let i=0;i<10;i++) {
   yield* until(r=>r.stable,5);
   const g=glass(),r=read();
   summary.readings.push({glassDivisionC:g.temperatureC,offScale:g.offScale,indicatedBathC:r.bathC,indicatedLiquidC:r.liquidC,commandC:r.bathSetC});
   yield* photo(`electronic-check-${i}`,`电子 CH B 为 ${r.bathC.toFixed(1)} °C，CH L 为 ${r.liquidC.toFixed(1)} °C；这是共同电子系统的示值`,V.bath());
   yield* photo(`glass-check-${i}`,g.offScale?'独立玻璃温度计液柱在刻度范围外；不把刻度端点当作温度读数':`独立 G1 温度计约 ${g.temperatureC.toFixed(1)} °C；原生分度 0.2 °C，右上为它的标定牌`,V.thermometer());
   if(true20(r))return;
   const change=g.offScale?(g.offScale==='below'?1:-1):20-g.temperatureC;
   const command=Math.max(E.bath.minC,Math.min(E.bath.maxC,r.bathSetC+change));
   if(command===r.bathSetC)throw Error('True reference temperature is not reachable at the controller stop');
   yield front();yield* turnTo('bath',command,()=>read().bathSetC,E.bath.perTurnC);
  }
  throw Error('Visible thermometer did not reach the reference division');
 }
 function density(fluid) {
  const r=read();
  if(!r.cellFull||r.fluid!==fluid||r.mode!=='loaded'||!true20(r))throw Error('Density bottle is not filled to its line');
  // The constants here mirror the engraved certificate; the numerator is the
  // actual readable balance measurement, not a private density parameter.
  const netMassG=r.massG-E.density.glassMassG;
  const rho=netMassG/E.density.volumeML*1000;
  if(!(rho>500&&rho<2000))throw Error('Unusable density measurement');
  const point={liquid:fluid,grossMassG:r.massG,emptyBottleG:E.density.glassMassG,
   bottleML:E.density.volumeML,netMassG,densityKgM3:rho,temperatureC:20};
  summary.readings.push(point);return point;
 }
 function* run(prefix,liquidName) {
  yield* press('draw');yield wait(2);
  yield* photo(`${prefix}-drawing`,`${liquidName}：吸液使左臂液面上升，右臂液面下降；总液量不变`,V.marks());
  yield* until(r=>r.mode==='ready');
  yield* until(true20,5);
  yield* photo(`${prefix}-ready`,`${liquidName}：弯月面已高于 A，通气口关闭；尚未开始计时`,V.marks());
  yield* press('start');yield wait(1);
  if(read().mode!=='flow')throw Error('Vent did not open');
  yield* photo(`${prefix}-vent`,`${liquidName}：打开通气口后靠重力流动；计时须等弯月面通过 A`,V.marks());
  yield* until(r=>r.gate==='timing',1,30);
  yield wait(12);
  if(read().gate!=='timing')throw Error('No visible A-to-B interval');
  yield* photo(`${prefix}-meniscus`,`${liquidName}：弯月面下降、接收臂液面上升，压头不断减小；不是恒压流量法`,V.marks());
  yield* photo(`${prefix}-running`,`${liquidName}：A 已触发，光电秒表正在累计同一标记体积的流时`,V.timer());
  yield* until(r=>r.gate==='complete',5,160);
  const r=read();
  if(!(r.elapsedS>10&&r.elapsedS<900&&true20(r)))throw Error('Visible thermal condition changed');
  const point={liquid:r.fluid,effluxS:r.elapsedS,temperatureC:glass().temperatureC+(r.liquidC-r.bathC),
   bathC:glass().temperatureC,indicatedBathC:r.bathC,indicatedLiquidC:r.liquidC,gate:r.gate};
  summary.readings.push(point);
  yield* photo(`${prefix}-time`,`${liquidName}：B 已通过，流时 ${r.elapsedS.toFixed(2)} s；秒表保持，但液体仍继续流动`,V.timer());
  return point;
 }
 function* actions() {
  note('overview','恒温奥斯特瓦尔德法：比较相同两刻线之间的流时，并独立测量密度',false);
  yield* photo('ostwald','U 形管、细毛细管、测量球泡与 A/B 两条蚀刻线；两端通大气时由液面差驱动',V.tube());
  yield* photo('certificate','读取参考液实测黏度、密度瓶体积和空瓶质量；不是未知液的答案',V.certificate());
  summary.readings.push({referenceViscosityMPaS:E.referenceViscosityPaS*1000,
   referenceTemperatureC:E.temperatureC,markedVolumeML:Number(MARKED_ML.toFixed(3))});
  yield front();
  yield* turnTo('bath',20,()=>read().bathSetC,E.bath.perTurnC);
  yield* turnTo('vacuum',5,()=>read().vacuumKPa,E.vacuum.perTurnPa/1000);
  yield* load('reference');yield* calibrateTemperature();
  yield* photo('bath',`电子通道：浴温 ${read().bathC.toFixed(1)} °C，液温 ${read().liquidC.toFixed(1)} °C；两者一致不代表电子零点准确`,V.bath());
  yield* photo('thermometer','独立标定玻璃温度计在 20.0 °C 刻线，按半格约 ±0.1 °C 读数；液温与浴温已平衡',V.thermometer20());
  const refDensity=density('reference');
  yield* photo('ref-density',`参考液：毛重 ${refDensity.grossMassG.toFixed(3)} g，减空瓶重后，用 10.000 mL 求密度`,V.density());
  yield* photo('density-mark','密度瓶液面必须到 10.000 mL 的细颈刻线；空瓶质量可在标定牌复核',V.densityMark());
  const refTime=yield* run('ref','参考液');
  yield* photo('receiving-level','计时结束后右臂仍接收液体；停止秒表没有冻结流体',V.receiver());
  yield* load('sample');
  const sampleDensity=density('sample');
  yield* photo('sample-density',`未知液 X：毛重 ${sampleDensity.grossMassG.toFixed(3)} g；同一密度瓶，不能省略密度比`,V.density());
  // Exercise a real recovery, not a reset of the liquid geometry.
  yield* press('draw');yield* until(r=>r.mode==='ready');
  yield* press('start');yield wait(9);
  yield* photo('retry','演示重试：本次只流了几秒，不能把未到 B 的读数当成完整流时',V.timer());
  const aborted=read().elapsedS;
  yield* press('reset');yield wait(1);
  if(read().gate!=='none'||read().elapsedS!==0||!read().charged)throw Error('Reset must clear only the clock');
  summary.readings.push({abortedLiquid:'sample',discardedTimeS:aborted});
  yield* photo('reset-head','RESET 清表并通气，液面不会跳回 A；必须重新 DRAW，再 VENT / START',V.marks());
  const sampleTime=yield* run('sample','未知液 X');
  const viscosity=E.referenceViscosityPaS*(sampleDensity.densityKgM3*sampleTime.effluxS)
   /(refDensity.densityKgM3*refTime.effluxS);
  summary.readings.push({densityRatio:sampleDensity.densityKgM3/refDensity.densityKgM3,
   timeRatio:sampleTime.effluxS/refTime.effluxS,method:'muX = muRef * rhoX*tX / (rhoRef*tRef)'});
  yield* photo('calculation','相同 A/B 体积与几何常数消去：μX = μ₀ ρX tX/(ρ₀ t₀)；提交动态黏度，单位 Pa·s',V.certificate());
  note('result',`由称量、温度和完整流时得到动态黏度约 ${viscosity.toFixed(6)} Pa·s；不是运动黏度`,true,5.5);
  yield {action:'answer',viscosity};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
