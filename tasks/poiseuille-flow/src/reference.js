import {referenceTools} from '../shared/bench-metrology.js';
import {referenceAccess} from './reference-access.js';
import {G} from './geometry.js';
import {pressureView,collectorView,calibrationView,tubeView,receiverView,sourceView} from './render.js';

export function createPolicy(rawState,rawRenderer,view,readDisplay) {
 const access=referenceAccess(rawState,rawRenderer,readDisplay,'pressure');
 const {state,renderer}=access,native=access.read;
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const read=()=>{const r=native();if(r.full||r.timerOver)throw Error('Collector interlock: drain/reset');return r;};
 function* photo(name,caption,pose) {
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* empty() {
  if(native().collecting)yield camera.hit('collect','press');
  if(native().volumeML>0&&!native().draining)yield camera.hit('drain','press');
  if(native().draining)yield wait(5);
  yield camera.hit('reset','press');
 }
 let dense=false;
 function* window(index) {
  const samples=[read().pressurePa];
  // Two short PUBLIC probes distinguish a steady display from a waveform.
  // No source period/phase/clock is read. Once observed, ripple is sampled over
  // the very same open collector gate, not before or after that interval.
  for(let i=0;i<2;i++){yield wait(.5);samples.push(read().pressurePa);}
  dense ||= Math.max(...samples)-Math.min(...samples)>2;
  if(dense) {
   for(let i=3;i<=60;i++) {
    yield wait(.5);const r=read();samples.push(r.pressurePa);
    if(index===1&&(i===6||i===12)) {
     yield* photo(`source-stroke-${i/2}`,i===6?'The reciprocating drive head of the upstream pressure source is in motion; the pressure acts on the capillary after being regulated by the regulator.':'The same pump head in a later mechanical position; changing the perspective does not affect the advancement time, and the liquid collection valve remains open.',sourceView(state));yield front();
    }
    if(i===30) {
     yield* photo(`pressure-window${index}`,`Group ${index} collection liquid: Current pressure difference value is ${r.pressurePa.toFixed(0)} Pa. This is a momentary value, not the average value over the entire segment.`,pressureView(state));yield front();
    }
   }
   const integral=samples.reduce((sum,p,i)=>sum+p*(i===0||i===60?1:i%2?4:2),0)/6;
   return {samples,meanIndicatedPa:integral/30,quadrature:'Simpson, 0.5 s public spacing'};
  }
  yield wait(4);samples.push(read().pressurePa);
  if(Math.max(...samples)-Math.min(...samples)>2) {dense=true;return null;}
  yield wait(25);samples.push(read().pressurePa);
  if(Math.max(...samples)-Math.min(...samples)>3) {
   // A slowly changing waveform was discovered late. The next acquisition is
   // dense; this volume is not combined with unsampled pressures.
   dense=true;return null;
  }
  return {samples,meanIndicatedPa:((samples[0]+samples[1])/4+(samples[1]+samples[2])/4+2*(samples[2]+samples[3])+12.5*(samples[3]+samples[4]))/30,
   quadrature:'steady native display, trapezoids at public 0,0.5,1,5,30 s'};
 }
 function* actions() {
  note('overview','Poiseuille Pipe Flow: Distinguishing Pressure Command, Pressure Difference Indication, and Timed Liquid Collection',false);
  yield* photo('capillary','Two pressure tapping points on a horizontal straight pipe; the inlet development section is not included in the measurement length L.',tubeView(state));yield front();
  yield* photo('calibration','Reading inner radius, distance between two pressure-taking ports, and calibration unit; not the outer diameter of the pipe or the total length of the pipe',calibrationView(state));yield front();
  yield* empty();
  yield camera.hit('pressure','turn',-20);yield wait(12);
  const zero=read().pressurePa;
  summary.readings.push({zeroIndicatedPa:zero,commandPa:read().setpointPa});
  yield* photo('zero',`After the command to reset the zero, the differential pressure reading was ${zero.toFixed(0)} Pa. This is the zero reading measured this time, not a liquid pressure drop.`,pressureView(state));yield front();
  const points=[];
  for(const [i,p] of [500,950,1400].entries()) {
   yield* turnTo('pressure',p,()=>native().setpointPa,G.pressurePerTurnPa);yield wait(8);
   let before=read(),acquisition;
   yield* photo(`pressure${i+1}`,`Group ${i+1}: SET is ${before.setpointPa.toFixed(0)} Pa, current differential pressure reading is ${before.pressurePa.toFixed(0)} Pa; continue monitoring during the collection period.`,pressureView(state));yield front();
   for(let attempt=0;attempt<2;attempt++) {
    before=read();yield camera.hit('collect','press');acquisition=yield* window(i+1);yield camera.hit('collect','press');
    if(acquisition)break;
    yield* empty();
   }
   if(!acquisition)throw Error('Pressure acquisition is unresolved');
   const after=read(),dV=after.volumeML-before.volumeML,dt=after.elapsedS-before.elapsedS;
   if(!(dV>0&&dt>0))throw Error('No timed volume was collected');
   const point={pressurePa:acquisition.meanIndicatedPa-zero,meanIndicatedPa:acquisition.meanIndicatedPa,
    zeroIndicatedPa:zero,pressureSamplesPa:acquisition.samples,quadrature:acquisition.quadrature,
    startVolumeML:before.volumeML,endVolumeML:after.volumeML,startTimeS:before.elapsedS,endTimeS:after.elapsedS,
    flowMLPerS:dV/dt};
   points.push(point);summary.readings.push(point);
   yield* photo(`volume${i+1}`,`Run ${i+1}. In ${dt.toFixed(1)} s, collect ${dV.toFixed(2)} mL. Average the pressure difference over the same collection interval and subtract its zero offset.`,collectorView(state));yield front();
   if(i<2)yield* empty();
  }
  const meanP=points.reduce((a,p)=>a+p.pressurePa,0)/points.length;
  const meanQ=points.reduce((a,p)=>a+p.flowMLPerS,0)/points.length;
  const slope=points.reduce((a,p)=>a+(p.pressurePa-meanP)*(p.flowMLPerS-meanQ),0)
   /points.reduce((a,p)=>a+(p.pressurePa-meanP)**2,0);
  const intercept=meanQ-slope*meanP;
  const maxResidual=Math.max(...points.map(p=>Math.abs(p.flowMLPerS-(slope*p.pressurePa+intercept))));
  if(!(slope>0)||maxResidual>Math.max(.001,meanQ*.02))throw Error('Measured pressure-flow relation is not linear');
  const {radiusM:r,lengthM:L}=G.tubes[state.variant];
  const viscosity=Math.PI*r**4/(8*L*slope*1e-6);
  summary.readings.push({radiusMM:r*1000,gaugeLengthMM:L*1000,slopeMLPerSPa:slope,interceptMLPerS:intercept,maxResidualMLPerS:maxResidual});
  yield* photo('receiver','Verifying the liquid level in the measuring cylinder: The liquid column and the volume screen come from the same receiving tube. RESET never drains the liquid.',receiverView(state));yield front();
  yield* photo('fit','To convert μ = πr⁴/(8Lk);mL/s × 10⁻⁶ to m³/s using the slope k of the relationship between mean pressure difference and flow rate',calibrationView(state));
  note('result',`The measured viscosity is approximately ${viscosity.toFixed(6)} Pa·s; a 4% relative tolerance is applied. The sampling scheme is merely an example and not a scoring procedure.`,true,5.5);
  yield {action:'answer',viscosity};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
