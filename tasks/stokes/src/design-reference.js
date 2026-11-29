import {referenceTools} from '../shared/bench-metrology.js';
import {G,monitorView,calibrationView,headView} from './design-geometry.js';
import {inferStokes} from './design-metrology.js';

export function createRotatingReference(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const read=()=>readDisplay();
 function frame(){
  const f=read().frame;
  if(!f||f.overload)throw Error('Need a completed, unsaturated CCD frame');
  return {...f};
 }
 function* photo(name,caption,pose=monitorView()){
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 note('rr-overview','With analyzer A fixed and rotating retarder Q in the beam, measure the harmonics of total intensity in the pupil-plane image.',false,4);
 function* actions(){
  yield* photo('rr-calibration','Read Q’s fast-axis zero and retardance, the fixed analyzer angle, and the extinction ratio.',calibrationView());
  summary.calibration=read().calibration;
  yield front();
  if(read().running)yield camera.hit('motor','press');
  if(read().power)yield camera.hit('power','press');
  yield* turnTo('speed',12,()=>read().speed,G.speedPitch);
  yield* turnTo('exposure',.020,()=>read().exposure,G.exposurePitch);
  const difference=((-read().jog+540)%360)-180;
  if(Math.abs(difference)>1e-6)yield camera.hit('jog','turn',difference/G.jogPitch);
  // Read actual encoder after physical servo motion, not its position demand.
  for(let k=0;k<16;k++){
   yield wait(2);
   const r=read(),error=((r.encoder+540)%360)-180;
   if(Math.abs(error)<.03&&Math.abs(r.omega)<.02)break;
   if(k===15)throw Error('Spindle did not settle');
  }
  yield camera.hit('record','press');
  const darkFrame=frame(),dark=darkFrame.power;
  summary.dark=darkFrame;
  yield* photo('rr-dark',`Switch off the source and integrate the dark frame for 20 ms. The reading is ${dark.toFixed(4)} mW.`);
  yield front();yield camera.hit('clear','press');
  yield camera.hit('power','press');yield camera.hit('motor','press');
  yield wait(2);
  yield* photo('rr-rotor','The motor accelerates and then rotates continuously; the positioning pins and screws of A remain fixed in place.',headView());
  yield wait(1);
  yield front();
  yield* photo('rr-live','The pupil image uses a fixed grayscale. Read the exposure-averaged encoder angle and integrated pixel intensity from the same frame.');
  const rows=[];
  for(let k=0;k<32;k++){
   yield wait(.5);
   yield camera.hit('record','press');
   const row=frame();rows.push(row);summary.readings.push(row);
   if(k===7)note('rr-observation-2',`Frame 8: θ̄=${row.angle.toFixed(2)}°, Σ=${row.power.toFixed(4)} mW; retain the sign of the 2θ term.`,false);
   if(k===23)note('rr-observation-4',`Frame 24: θ̄=${row.angle.toFixed(2)}°, Σ=${row.power.toFixed(4)} mW; retaining constants and the 4θ term.`,false);
  }
  // No source state, source power, background, throughput or target access.
  const fit=inferStokes(rows,summary.calibration,dark);
  summary.fit=fit;
  summary.method='Dark-subtracted least squares: 1, cos2α, sin2α, cos4α, sin4α; encoder exposure-span MTF. Calibrated fixed analyzer; normalize fitted S0. No removal or complementary projections.';
  yield camera.hit('motor','press');yield wait(2);
  yield* photo('rr-harmonics',`The 32 readings span more than 180°. The RMS residual of the harmonic fit is ${fit.residualRMS.toFixed(5)} mW.`);
  const [s1,s2,s3]=fit.normalized.map(x=>Number(x.toFixed(5)));
  note('rr-result',`With (+Y,−Z), s3=2 Im(E0*E1)/S0: s1=${s1.toFixed(4)}, s2=${s2.toFixed(4)}, s3=${s3.toFixed(4)}.`,true,6);
  yield {action:'answer',s1,s2,s3};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
