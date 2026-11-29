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
  yield* photo(`${fluid}-load`,fluid==='reference'?'Load the reference liquid with the metering pump. The flow timer starts separately.':'Recycle the previous liquid, then fill with X; changing the liquid does not start the timing.',V.load());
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
   yield* photo(`electronic-check-${i}`,`Electronic channel B reads ${r.bathC.toFixed(1)} °C and channel L reads ${r.liquidC.toFixed(1)} °C. Both use the same readout electronics.`,V.bath());
   yield* photo(`glass-check-${i}`,g.offScale?'The liquid column of the independent glass thermometer is outside the scale range; do not take the scale endpoints as temperature readings.':`The independent G1 thermometer reads about ${g.temperatureC.toFixed(1)} °C, with 0.2 °C scale divisions. Its calibration plate is at the upper right.`,V.thermometer());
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
  yield* photo(`${prefix}-drawing`,`${liquidName}: As the liquid is absorbed, the liquid level on the left arm rises, while that on the right arm drops; the total volume of liquid remains unchanged.`,V.marks());
  yield* until(r=>r.mode==='ready');
  yield* until(true20,5);
  yield* photo(`${prefix}-ready`,`${liquidName}. The meniscus is above A, the vent is closed, and timing has yet to start.`,V.marks());
  yield* press('start');yield wait(1);
  if(read().mode!=='flow')throw Error('Vent did not open');
  yield* photo(`${prefix}-vent`,`${liquidName}. Open the vent to start gravity flow. Start timing when the meniscus crosses A.`,V.marks());
  yield* until(r=>r.gate==='timing',1,30);
  yield wait(12);
  if(read().gate!=='timing')throw Error('No visible A-to-B interval');
  yield* photo(`${prefix}-meniscus`,`${liquidName}. The meniscus falls while the receiving-arm level rises, so the pressure head decreases throughout the run.`,V.marks());
  yield* photo(`${prefix}-running`,`${liquidName}. The liquid has passed A. The photoelectric timer is measuring the time for the marked volume to flow.`,V.timer());
  yield* until(r=>r.gate==='complete',5,160);
  const r=read();
  if(!(r.elapsedS>10&&r.elapsedS<900&&true20(r)))throw Error('Visible thermal condition changed');
  const point={liquid:r.fluid,effluxS:r.elapsedS,temperatureC:glass().temperatureC+(r.liquidC-r.bathC),
   bathC:glass().temperatureC,indicatedBathC:r.bathC,indicatedLiquidC:r.liquidC,gate:r.gate};
  summary.readings.push(point);
  yield* photo(`${prefix}-time`,`${liquidName}. The liquid has passed B in ${r.elapsedS.toFixed(2)} s. The timer holds the reading while the liquid keeps flowing.`,V.timer());
  return point;
 }
 function* actions() {
  note('overview','Use the isothermal Ostwald method. Compare the flow times between the same two graduation marks and measure density independently.',false);
  yield* photo('ostwald','U-shaped tube, thin capillary, measuring bulb, and two etching lines A/B; driven by the liquid level difference when both ends are open to the atmosphere',V.tube());
  yield* photo('certificate','Read the measured viscosity of the reference liquid, the pycnometer volume, and the empty bottle mass.',V.certificate());
  summary.readings.push({referenceViscosityMPaS:E.referenceViscosityPaS*1000,
   referenceTemperatureC:E.temperatureC,markedVolumeML:Number(MARKED_ML.toFixed(3))});
  yield front();
  yield* turnTo('bath',20,()=>read().bathSetC,E.bath.perTurnC);
  yield* turnTo('vacuum',5,()=>read().vacuumKPa,E.vacuum.perTurnPa/1000);
  yield* load('reference');yield* calibrateTemperature();
  yield* photo('bath',`Electronic channel: Bath temperature is ${read().bathC.toFixed(1)} °C, liquid temperature is ${read().liquidC.toFixed(1)} °C; the consistency does not guarantee the accuracy of the electronic zero point.`,V.bath());
  yield* photo('thermometer','The independently calibrated glass thermometer is calibrated at 20.0 °C. Readings are taken with a half-grid division of approximately ±0.1 °C; the liquid temperature and the bath temperature are balanced.',V.thermometer20());
  const refDensity=density('reference');
  yield* photo('ref-density',`Reference liquid: Gross weight ${refDensity.grossMassG.toFixed(3)} g. After subtracting the weight of the empty bottle, use 10.000 mL to calculate the density.`,V.density());
  yield* photo('density-mark','The liquid level in the density bottle must reach 10.000 mL with a fine-neck scale; the mass of the empty bottle can be verified by referring to the calibration mark.',V.densityMark());
  const refTime=yield* run('ref','Reference liquid');
  yield* photo('receiving-level','After the timing ends, the right arm still receives liquid; the stopwatch is stopped, but the fluid is not frozen.',V.receiver());
  yield* load('sample');
  const sampleDensity=density('sample');
  yield* photo('sample-density',`Unknown liquid X: Gross weight ${sampleDensity.grossMassG.toFixed(3)} g; The same density bottle, the density ratio cannot be omitted.`,V.density());
  // Exercise a real recovery, not a reset of the liquid geometry.
  yield* press('draw');yield* until(r=>r.mode==='ready');
  yield* press('start');yield wait(9);
  yield* photo('retry','Demonstration retry: Only a few seconds have passed this time, so it is not possible to consider the readings that have not reached point B as a complete stream.',V.timer());
  const aborted=read().elapsedS;
  yield* press('reset');yield wait(1);
  if(read().gate!=='none'||read().elapsedS!==0||!read().charged)throw Error('Reset must clear only the clock');
  summary.readings.push({abortedLiquid:'sample',discardedTimeS:aborted});
  yield* photo('reset-head','RESET involves clearing the table and venting the gas, so the liquid level will not jump back to A. It is necessary to DRAW again and then VENT / START.',V.marks());
  const sampleTime=yield* run('sample','Unknown liquid X');
  const viscosity=E.referenceViscosityPaS*(sampleDensity.densityKgM3*sampleTime.effluxS)
   /(refDensity.densityKgM3*refTime.effluxS);
  summary.readings.push({densityRatio:sampleDensity.densityKgM3/refDensity.densityKgM3,
   timeRatio:sampleTime.effluxS/refTime.effluxS,method:'muX = muRef * rhoX*tX / (rhoRef*tRef)'});
  yield* photo('calculation','Same A/B volume and geometric constant elimination: μX = μ₀ ρX tX/(ρ₀ t₀); submit dynamic viscosity, unit Pa·s',V.certificate());
  note('result',`From weighing, temperature, and a complete flow time, the dynamic viscosity is approximately ${viscosity.toFixed(6)} Pa·s; this is not the kinematic viscosity.`,true,5.5);
  yield {action:'answer',viscosity};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
