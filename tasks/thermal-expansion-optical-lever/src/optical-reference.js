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
  yield* photo(name+'-ruler','The zero line of the vertical ruler is the incident light axis; a downward movement of the light spot indicates a positive direction.',opticalViews.ruler(state));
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
  note('overview','Furnace, three-foot optical lever, and scale for the reflected spot',false);
  yield* photo('dimensions','Reading the calibrated length L₀ and the three-legged baseline b',opticalViews.dimensions(state));
  yield front();
  yield* photo('lever','The two rear feet define the pivot axis. The front foot contacts the rod end, and the mirror center lies on the pivot axis.',opticalViews.lever(state));
  yield front();
  // An ordinary carriage adjustment, calibrated by the visible rail scale.
  yield camera.hit('distance','turn',(1100-read().distanceMm)/OPT.distancePerTurnMm);
  yield* photo('distance','Measure the distance D from the guide rail scale and the red indicator to the vertical scale.',opticalViews.distance(state));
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
  yield* photo('cold-temperature','Cold rod temperature = '+cold.temperatureC.toFixed(1)+' °C',opticalViews.temperature(state));
  yield front();
  yield* scalePhoto('cold-spot','Cold spot position s₁ = '+cold.scaleMm.toFixed(1)+' mm',cold);
  yield front();
  yield camera.hit('target','turn',OPT.targetTravelTurns);
  note('heating','Connect the electric furnace. First, observe the temperature lag and the movement of the light spot. Do not consider the set temperature as the actual temperature of the rod.');
  yield camera.hit('power','press');
  for(let i=0;i<6;i++)yield wait(30);
  const warm=read();summary.readings.push({kind:'warming',...warm});
  yield* photo('warming-temperature','During heating, measured rod temperature = '+warm.temperatureC.toFixed(1)+' °C',opticalViews.temperature(state));
  yield front();
  yield* scalePhoto('warming-spot',' and spot position = '+warm.scaleMm.toFixed(1)+' mm before equilibrium.',warm);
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
  yield* photo('hot-temperature','Hot rod temperature = '+hot.temperatureC.toFixed(1)+' °C',opticalViews.temperature(state));
  yield front();
  yield* scalePhoto('hot-spot','Hot spot position s₂ = '+hot.scaleMm.toFixed(1)+' mm',hot);
  const alpha=coefficientFromReadings(cold,hot);
  note('result','Divide the change in b·sin[½ arctan(s/D)] between the two states by L₀ΔT. This gives α ≈ '+alpha.toFixed(2)+' × 10⁻⁶/K',true,5.5);
  yield {action:'answer',alpha};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
