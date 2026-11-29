import {referenceTools} from '../shared/bench-metrology.js';
import {G,counterView,sourceView,opticsView,signalView} from './ratio-geometry.js';

// Only native, displayed counter/photodiode/controller readbacks enter this
// policy. In particular no carriage coordinate, motor gain or specimen
// wavelength is available to the calculation.
export function createRatioPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,front,wait}=referenceTools(state,renderer,view);
 const read=()=>structuredClone(readDisplay());
 note('ratio-overview','Both lasers share the interferometer arms and moving mirror. Compare their fringe counts over the same gate interval.',false);
 function* photo(name,caption,pose) {
  yield front();note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* actions() {
  yield* photo('ratio-sources','Let R be the known reference laser with a wavelength of 632.800 nm, and let X be the laser to be measured. Both beams of orthogonal polarized light are used in the experiment.',sourceView());
  yield* photo('ratio-optics','The input polarizing beam splitter combines the beams. A 50:50 splitter forms the two arms, and the output polarizing splitter sends R and X to separate detectors.',opticsView());
  yield front();
  if(read().gate)yield camera.hit('counter:gate','press');
  if(read().running){yield camera.hit('scan:run','press');yield wait(1);}
  for(const c of ['R','X'])if(!read().sources[c])yield camera.hit('source:'+c,'press');
  for(const a of ['moving','fixed'])if(!read().shutters[a])yield camera.hit(a+':shutter','press');
  yield camera.hit('scan:speed','turn',(70-read().speed)/G.speedPitch);
  yield camera.hit('scan:run','press');yield wait(2);
  if(read().limit){yield camera.hit('scan:direction','press');yield camera.hit('scan:run','press');yield wait(2);}
  yield camera.hit('counter:reset','press');
  yield* photo('ratio-zero','Run in one direction to take up backlash and settle the motion. Close the gate and reset both counters to 000000.',counterView());
  summary.readings.push({stage:'zero',...read()});
  note('ratio-gate','Open the common gate. Each counter records the rising edges of its own detector signal.');
  yield camera.hit('counter:gate','press');
  let middle=false,signal=false;
  for(let i=0;read().R<600;i++) {
   if(i>500)throw Error('No adequate optical counts: inspect light and alignment');
   yield wait(.2);
   const r=read();summary.readings.push({stage:'scan',...r});
   if(r.overflow)throw Error('Counter overflow');
   if(r.limit&&r.R<600) {
    yield camera.hit('counter:gate','press');yield front();
    yield camera.hit('scan:direction','press');yield camera.hit('scan:run','press');yield wait(2);
    yield camera.hit('counter:reset','press');
    yield* photo('ratio-return','Reach the travel switch, reverse pre-run, then reset again. Use the complete common counting window.',counterView());
    yield camera.hit('counter:gate','press');
   }
   if(!signal&&r.R>=100) {
    signal=true;
    yield* photo('ratio-signals','The two monochromatic cameras and the central photodetector use the same propagation field; the rolling trace lines represent the actual sampling voltages.',signalView());
    yield wait(.2);yield front();
    const pose=counterView();yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
   }
   if(!middle&&r.R>=300) {
    middle=true;note('ratio-progress','During one mirror displacement, both fringe counts rise together at different rates.');yield wait(.2);
   }
  }
  yield camera.hit('counter:gate','press');
  const measured=read();summary.readings.push({stage:'held',...measured});
  if(measured.X<300)throw Error('Insufficient test-light counts');
  yield front();if(read().running)yield camera.hit('scan:run','press');yield wait(1);
  yield* photo('ratio-counts',`The common gate is closed. N_R = ${measured.R} and N_X = ${measured.X}. Stopping the motor preserves these counts.`,counterView());
  const lambda=measured.referenceNm*measured.R/measured.X;
  summary.calculation={referenceNm:measured.referenceNm,referenceCount:measured.R,testCount:measured.X,wavelengthNm:lambda};
  note('ratio-result',`λ_X = 632.800 × ${measured.R} / ${measured.X} = ${lambda.toFixed(2)} nm. Counting several hundred fringes reduces the relative uncertainty of the integer endpoints.`,true,5.5);
  yield {action:'answer',lambda:Number(lambda.toFixed(3))};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
