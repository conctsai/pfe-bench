import {referenceTools} from '../shared/bench-metrology.js';
import {G,meterView,calibrationView,compensatorView,signed180} from './senarmont-geometry.js';
import {fitNull,inferCompensation} from './senarmont-metrology.js';

export function createSenarmontReference(state,renderer,view,readDisplay){
 const {camera,summary,note,front,wait,turnTo}=referenceTools(state,renderer,view);
 const read=()=>readDisplay();
 function* photo(name,caption,pose=meterView()){
  yield front();note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* meterCamera(){
  yield front();const p=meterView();yield camera.lookAt(p.target,p.horizontal,p.vertical,p.zoom);
 }
 function* setAngle(id,value){
  const d=((value-read().demands[id]+540)%360)-180;
  if(Math.abs(d)>.004)yield camera.hit(id,'turn',d/G.anglePitch);
 }
 function* settled(){
  for(let k=0;k<12;k++){
   yield wait(2);
   if(!read().moving){yield wait(.4);return;}
  }
  throw Error('Sénarmont stage did not reach its public demand');
 }
 function measured(stage){
  const r=read();if(r.overload||r.moving)throw Error('Need settled, unsaturated native meters');
  const row={stage,angle:r.encoders.A,power:r.power,overload:r.overload,
   encoders:{...r.encoders},slide:r.slide,time:r.time,range:r.range};
  summary.readings.push(row);return row;
 }
 function* nullScan(stage,origin){
  const rows=[];
  // Locate a null over a complete 180-degree analyser period. These are
  // public handwheel turns, settled encoder reads, and manual STORE presses.
  for(let k=0;k<6;k++){
   yield* setAngle('A',origin+k*30);yield* settled();yield camera.hit('record','press');
   rows.push(measured(stage));
  }
  const coarse=fitNull(rows);
  // Physically visit both sides and the fitted minimum; never substitute a
  // computed minimum intensity or target angle for an observed reading.
  for(const offset of [-3,3,0]){
   yield* setAngle('A',Math.round((coarse.nullAngle+offset)*100)/100);
   yield* settled();yield camera.hit('record','press');rows.push(measured(stage));
  }
  return {rows,fit:fitNull(rows),observed:rows.at(-1)};
 }
 note('sm-overview','Inspect the P–X–Qc–A optical path. X has its fast axis at +45°. The stage translates laterally and all plates remain at normal incidence.',false,4);
 function* actions(){
  yield* photo('sm-calibration','Read the Qc calibration at 635 nm, the three angle zeros, the X fast-axis direction, and the extinction ratio.',calibrationView());
  const cal=read().calibration;summary.calibration=cal;
  yield* meterCamera();
  if(read().lamp)yield camera.hit('power','press');
  while(read().range!==2)yield camera.hit('range','press');
  yield* setAngle('P',cal.zeros.P);yield* setAngle('Q',cal.zeros.Q);
  yield* setAngle('A',cal.zeros.A+90);
  yield* turnTo('X',G.slideMax,()=>read().slideDemand,G.slidePitch);
  yield* settled();yield camera.hit('record','press');
  const dark=measured('dark');summary.dark=dark;
  yield* photo('sm-dark',`With the source off and X at OUT, the dark reading is ${dark.power.toFixed(4)} mW. The polarizer axis is parallel to the Q fast axis.`);
  yield camera.hit('power','press');yield wait(2);
  const baseline=yield* nullScan('baseline',cal.zeros.A);
  summary.baseline=baseline;
  yield* photo('sm-baseline',`With X out of the beam, the extinction reference is A₀ = ${baseline.fit.nullAngle.toFixed(3)}°. The analyzer stops at ${baseline.observed.angle.toFixed(2)}°, where I = ${baseline.observed.power.toFixed(4)} mW.`);

  yield* turnTo('X',0,()=>read().slideDemand,G.slidePitch);
  yield wait(1.8);
  const slide=read().slide;
  yield* photo('sm-insertion','Translate X back onto the optical axis and wait for the IN stop. Its metal rim blocks the light briefly during travel.',
   {horizontal:57,vertical:24,zoom:3.5,target:[G.sampleX+G.sampleHalfDepth+.2,G.axisY+slide+28,G.axisZ]});
  yield wait(1);yield* meterCamera();yield* settled();
  const parallel=yield* nullScan('Q-fast-parallel',cal.zeros.A);
  summary.parallel=parallel;
  const shift=signed180(parallel.fit.nullAngle-baseline.fit.nullAngle);
  yield* photo('sm-plus-null',`With the Q fast axis parallel to P, measure A₊ = ${parallel.fit.nullAngle.toFixed(3)}° and its shift Δ₊ = ${shift.toFixed(3)}° from the reference. Check the minimum at offsets of 3° on both sides.`);

  yield* setAngle('Q',cal.zeros.Q+90);yield wait(.5);
  yield* photo('sm-branch-flip','Rotate the fast axis of the independent Qc by 90°; keep P and X unchanged, and use the second physical configuration to check the displacement sign and branches.',compensatorView());
  yield wait(.8);yield* meterCamera();yield* settled();
  const orthogonal=yield* nullScan('Q-fast-orthogonal',cal.zeros.A);
  summary.orthogonal=orthogonal;
  const fit=inferCompensation(baseline.rows,parallel.rows,orthogonal.rows,cal.compensatorRetardance);
  if(!fit.branchConsistent)throw Error('Compensator reversal did not verify the sign/branch');
  summary.fit=fit;
  summary.method='Measured analyser extinction baseline, compensated null, and independent Q-fast-axis +90 deg reversal. Native encoder / mW least-squares null locations, with physical ±3 deg dither. Principal half-angle branch; calibrated nonideal Q correction, no private sample reads.';
  yield* photo('sm-minus-null',`With the Q fast axis perpendicular to P, A₋ = ${fit.minus.nullAngle.toFixed(3)}° and Δ₋ = ${fit.shiftMinus.toFixed(3)}°. The two measured shifts depart from mirror symmetry by ${fit.mirrorErrorDegrees.toFixed(3)}°.`);
  const delta=Number(fit.delta.toFixed(3));
  note('sm-result',`At Q = 90°, δ = 2|Δ|. The two measured extinction angles and branch check give principal retardance δ = ${delta.toFixed(3)}° (0–180°). Account for the finite light level at extinction.`,true,6);
  yield {action:'answer',delta};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
