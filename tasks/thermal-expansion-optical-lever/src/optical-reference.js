import {referenceTools} from '../shared/bench-metrology.js';
import {OPT, opticalLayout, opticalViews} from './optical-geometry.js';
import {coefficientFromReadings} from './optical-physics.js';
import {createArrayPolicy} from './optical-array-reference.js';

export function createOpticalPolicy(state, renderer, view, read) {
 if(state.instrument.thermalMode==='end-sink-array')return createArrayPolicy(state,renderer,view);
 const {camera, summary, note, front, wait} = referenceTools(state, renderer, view);
 function* photo(name, caption, pose) {
  note(name, caption);
  yield camera.lookAt(pose.target, pose.horizontal, pose.vertical, pose.zoom);
 }
 function* scalePhoto(name, caption, reading) {
  yield* photo(name+'-ruler','竖尺零线是入射光轴；光点下移为正',opticalViews.ruler(state));
  // Focus on the location transcribed from the actual scale, not a hidden
  // extension or target. The full ruler is visible before this closeup.
  const p=opticalLayout(reading.L0mm,reading.baselineMm,reading.distanceMm);
  yield* photo(name,caption,{horizontal:-90,vertical:0,zoom:12,
   target:[p.screenX-.05,OPT.mirrorY,p.pivotZ-reading.scaleMm]});
 }
 function stable(a,b) {
  return Math.abs(a.temperatureC-b.temperatureC)<=.10001 && Math.abs(a.scaleMm-b.scaleMm)<=.20001;
 }
 function* actions() {
  note('overview','加热炉、三足光杠杆与反射光点标尺',false);
  yield* photo('dimensions','读取标定长度 L₀ 与三足基线 b',opticalViews.dimensions(state));
  yield front();
  yield* photo('lever','后两足支承转轴，前一足接触棒顶；镜面中心在转轴上',opticalViews.lever(state));
  yield front();
  // An ordinary carriage adjustment, calibrated by the visible rail scale.
  yield camera.hit('distance','turn',(1100-read().distanceMm)/OPT.distancePerTurnMm);
  yield* photo('distance','从导轨标尺和红色指标读取镜面到竖尺的距离 D',opticalViews.distance(state));
  yield front();
  if(state.controls.power)yield camera.hit('power','press');
  let last=read(), count=0, cooled=false;
  for(let i=0;i<250;i++) {
   yield wait(30);
   const now=read();
   count=stable(last,now)&&Math.abs(now.temperatureC-now.referenceC)<=.1?count+1:0;
   last=now;
   if(count>=3){cooled=true;break;}
  }
  if(!cooled)throw Error('Cold readings did not settle');
  const cold=read();summary.readings.push({kind:'cold',...cold});
  yield* photo('cold-temperature','冷态棒温 '+cold.temperatureC.toFixed(1)+' °C',opticalViews.temperature(state));
  yield front();
  yield* scalePhoto('cold-spot','冷态光点 s₁ = '+cold.scaleMm.toFixed(1)+' mm',cold);
  yield front();
  yield camera.hit('target','turn',OPT.targetTravelTurns);
  note('heating','接通电炉，先观察温度滞后与光点移动，不把设定温度当作棒温');
  yield camera.hit('power','press');
  for(let i=0;i<6;i++)yield wait(30);
  const warm=read();summary.readings.push({kind:'warming',...warm});
  yield* photo('warming-temperature','加热中：实测棒温 '+warm.temperatureC.toFixed(1)+' °C',opticalViews.temperature(state));
  yield front();
  yield* scalePhoto('warming-spot','加热中光点 '+warm.scaleMm.toFixed(1)+' mm，尚未平衡',warm);
  yield front();
  last=read();count=0;let settled=false;
  for(let i=0;i<100;i++) {
   yield wait(30);
   const now=read();count=stable(last,now)?count+1:0;last=now;
   // At least 480 s heating and three consecutive stable, native readings.
   if(i>=9 && count>=3 && now.temperatureC-cold.temperatureC>15){settled=true;break;}
  }
  if(!settled)throw Error('Hot readings did not settle');
  const hot=read();summary.readings.push({kind:'hot',...hot});
  yield* photo('hot-temperature','热态棒温 '+hot.temperatureC.toFixed(1)+' °C',opticalViews.temperature(state));
  yield front();
  yield* scalePhoto('hot-spot','热态光点 s₂ = '+hot.scaleMm.toFixed(1)+' mm',hot);
  const alpha=coefficientFromReadings(cold,hot);
  note('result','用 b·sin[½ arctan(s/D)] 的两态差除以 L₀ΔT；α ≈ '+alpha.toFixed(2)+' × 10⁻⁶/K',true,5.5);
  yield {action:'answer',alpha};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
