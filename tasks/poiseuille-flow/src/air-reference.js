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
  yield* photo(`${prefix}-dose-start`,`Recording pump encoder starting point: ${before.deliveredML.toFixed(4)} mL, ${before.clockS.toFixed(1)} s; flow rate cannot be set to only SET.`,V.delivery());
  yield wait(10);const after=read();usable(after);
  if(Math.abs(after.xMM-before.xMM)>.101)throw Error('Moving air interface still stores liquid: wait longer');
  const p=reduction(before,after,b);summary.readings.push(p);
  yield* photo(`${prefix}-ruler`,`Mantle ${after.xMM.toFixed(1)} mm: The actual boundary between the liquid and the air; this position corresponds to the original millimeter scale above.`,V.meniscus());
  yield* photo(`${prefix}-position`,`The displacement of the air compression, with coordinates x = ${after.xMM.toFixed(1)} mm on the original interface and a relative static position of ${b.x0MM.toFixed(1)} mm, reflects the effect of air compression.`,V.reader());
  yield* photo(`${prefix}-dose-end`,`The endpoint is ${after.deliveredML.toFixed(4)} mL at ${after.clockS.toFixed(1)} s. The measured flow rate over this interval is Q = ${(p.flowM3S*1e6).toFixed(4)} mL/s.`,V.delivery());
  return p;
 }
 function* actions() {
  note('air-overview','Constant flow volume method: Liquid pump - Y connector - Atmospheric outlet; The injection piston changes the calibrated volume in the connected gas.',false);
  yield* photo('air-circuit','Identifying three sections of the pipe along the actual flow path: the inlet capillary, the outlet capillary, and the transparent side arm leading to the sealed gas; not a pressure gauge with a collection meter.',V.circuit());
  yield* photo('air-certificate','Reading of inner radius, effective length, side tube cross-sectional area, and volume calibration of the original connector; this is a geometric calibration, not a pressure difference display.',V.certificate());
  yield* photo('air-connection','Check the actual gas connection at the sealed end; even spaces without markings can store gas, which does not equal zero volume.',V.connection());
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
  yield* photo('air-ambient',`Atmospheric independent barometer: ${read().barometerKPa.toFixed(2)} kPa; Temperature: ${read().temperatureC.toFixed(1)} °C. It does not have a Y connector connected.`,V.barometer());
  yield* photo('air-fixed-gas','First, set the reference state by ventilating the system, then lock the gas piston. The volume of the gas syringe\'s calibration is 0.250 mL.',V.gasControls());
  yield* press('vent');const b=baseline();summary.readings.push({baseline:b});
  yield* photo('air-zero',`During air sealing, the static x₀ = ${b.x0MM.toFixed(1)} mm; it can be seen that the calibrated volume is not necessarily equal to the total volume of connected air. At this moment, the gas has reached equilibrium with the atmosphere.`,V.meniscus());
  const points=[];
  for(const [i,rate] of [1.2,2.4,3.6].entries()) {
   yield front();yield* turnTo('rate',rate,()=>read().rateMLMin,A.pump.perTurnMLMin);
   if(read().mode!=='run')yield* press('run');
   if(i===0) {
    yield wait(1);
    yield* photo('air-transient','After startup, the piston accelerates to a limited extent, and the interface continues to move. Some of the pumped liquid is compressing the air, resulting in an outlet flow rate that is not equal to the pump flow rate.',V.meniscus());
   }
   points.push(yield* point(`air-rate${i+1}`,b));
  }
  const steadyX=read().xMM;
  yield* press('run');yield wait(1);const tail1=read();
  yield* photo('air-stop-early','Stopping the pump does not mean stopping the flow: The motor decelerates, and the compressed air still pushes the liquid through the outlet, causing the meniscus to begin retreating.',V.meniscus());
  yield wait(4);const tail5=read();
  yield* photo('air-residual-discharge',`After the pump is stopped, the interface retreats from ${steadyX.toFixed(1)} mm to ${tail5.xMM.toFixed(1)} mm; the gas pressure decreases as the residual liquid is drained.`,V.reader());
  yield* until(r=>Math.abs(r.xMM-b.x0MM)<.101,4);
  summary.readings.push({stoppedSteadyXMM:steadyX,afterStop1sMM:tail1.xMM,afterStop5sMM:tail5.xMM,returnedXMM:read().xMM});
  yield* photo('air-return-zero','Once the stationary interface returns to the reference position, check the trapped air for leaks and the outlet for free venting. Resetting the meter leaves the liquid level unchanged.',V.meniscus());
  // A second *fixed* gas volume checks the displacement/volume calibration.
  yield* press('vent');yield front();yield* turnTo('gas',.550,()=>read().gasSetML,A.gas.perTurnML);
  yield wait(1);
  yield* photo('air-gas-motion','After ventilation is unlocked, the second piston moves back at a limited speed; what changes is the visible gas volume, not the unknown viscosity.',V.gas());
  yield* until(r=>!r.gasMoving,1);yield wait(3);yield* press('vent');const b2=baseline();
  summary.readings.push({secondBaseline:b2});
  yield* photo('air-gas-calibration','Adjust the fixed air syringe to 0.550 mL, re-seal it, and record the reference position. Change the independent gas geometric parameters under the same measured flow rate.',V.gasControls());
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
  yield* photo('air-reduction','Set w = A(x−x₀), z = V_cal−w, and b = P₀w/Q. Fit the slope of b against z across independent conditions to find flow resistance, then calculate μ. The uncalibrated chamber volume need not be assumed.',V.certificate());
  yield* photo('air-uncertainty',`The position readings across the different settings calibrate the gas volume. The combined RMS calibration contribution from r, L, and the pump is about ${(100*listedCalibrationRSS).toFixed(1)}%. The two-parameter fit adds a separate resolution uncertainty.`,V.reader());
  yield* press('run');yield wait(3);
  note('air-result',`The viscosity of the liquid measured is ${viscosity.toFixed(6)} Pa·s; still using a 4% relative tolerance as the original task. Residual drainage continues after the pump is stopped.`,true,6);
  yield {action:'answer',viscosity};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
