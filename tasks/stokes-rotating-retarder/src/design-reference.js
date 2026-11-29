import {referenceTools} from '../shared/bench-metrology.js';
import {G,monitorView,calibrationView,headView} from './design-geometry.js';
import {inferNativeStokes} from './design-metrology.js';

export function createRotatingReference(state,renderer,view,readNative) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const read=()=>{
  const r=readNative();
  if(!('encoder' in r))throw Error('CCD panel must be visibly readable before acquisition');
  return r;
 };
 function frame(){
  const f=read().frame;
  if(!f||f.overload)throw Error('Need a completed, unsaturated CCD frame');
  // Only values actually printed on the current frame display. In particular,
  // no integrated mean angle, ADC sum, private time trace or source state.
  const {endAngle,travel,exposure,rateOpen,rateClose,code,mode,u,v,temperature,overload}=f;
  return {endAngle,travel,exposure,rateOpen,rateClose,code,mode,u,v,temperature,overload};
 }
 function* photo(name,caption,pose=monitorView()){
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 note('rr-overview','Inspect the fixed analyzer A, rotating D/Q stack, and pupil-plane CCD. The controller reports angle, pixel code in DN, and frame temperature.',false,4);
 function* actions(){
  yield* photo('rr-calibration','Read the calibration plate for Q/D/A, the logarithmic readout, source temperature coefficient, shutter, and encoder.',calibrationView());
  const calibration=readNative().calibration;
  if(!calibration)throw Error('Calibration plaque must be visibly readable');
  summary.calibration=calibration;
  yield front();
  yield* photo('rr-setup','On the controller, locate the pupil-plane touch probe, PEAK display, LIVE encoder reading, and SET command.');
  // A manual native cell selection. The calibrated response uses the u/v
  // subsequently printed by the instrument, not this helper's geometry.
  yield camera.hit('probe:20:23','press');
  if(read().running)yield camera.hit('motor','press');
  if(read().power)yield camera.hit('power','press');
  yield* turnTo('speed',1500,()=>read().speed,G.speedPitch);
  yield* turnTo('exposure',.020,()=>read().exposure,G.exposurePitch);
  const difference=((-read().jog+540)%360)-180;
  if(Math.abs(difference)>1e-6)yield camera.hit('jog','turn',difference/G.jogPitch);
  // Demand is not the achieved angle. HOLD must physically settle.
  for(let k=0;k<16;k++){
   yield wait(2);
   const r=read(),error=((r.encoder+540)%360)-180;
   if(Math.abs(error)<.03&&Math.abs(r.omega)<.02)break;
   if(k===15)throw Error('Spindle did not settle');
  }
  yield camera.hit('record','press');
  const darkFrame=frame();
  summary.dark=darkFrame;
  yield* photo('rr-dark',`Light source OFF; 20 ms dark field, selected pixel ${darkFrame.code} DN; CCD coordinates (${darkFrame.u.toFixed(3)}, ${darkFrame.v.toFixed(3)}) mm.`);
  yield camera.hit('clear','press');
  yield camera.hit('power','press');yield camera.hit('motor','press');
  for(let k=0;k<8;k++){
   yield wait(2);
   const r=read(),f=frame();
   if(Math.abs(f.rateOpen-f.rateClose)<=.1&&Math.abs(r.omega-r.speed)<=.05)break;
   if(k===7)throw Error('Spindle did not reach steady speed');
  }
  yield front();
  yield* photo('rr-rotor','Identify the gold Q fast-axis mark, cyan D transmission-axis mark, and white angle index on the rotor. Check the fixed analyzer’s locating pin and screws.',headView());
  yield front();
  yield* photo('rr-live','CLOSE gives the frame’s shutter-closing angle. FRAME shows the angular travel and speed during that exposure. LIVE shows the current encoder angle.');
  const rows=[];
  // 50 ms is deliberately not a full-period strobe at 1500 deg/s. Sampling
  // does not require a wall-clock reaction; only public wait advances time.
  for(let k=0;k<24;k++){
   yield wait(.05);yield camera.hit('record','press');
   const row=frame();rows.push(row);summary.readings.push(row);
   if(k===3)note('rr-observation-2',`Stored frame 4. CLOSE = ${row.endAngle.toFixed(2)}°, PIXEL = ${row.code} DN, angular travel during exposure = ${row.travel.toFixed(2)}°, Th = ${row.temperature.toFixed(1)} °C.`,false);
   if(k===23)note('rr-observation-4',`Stored frame 24. CLOSE = ${row.endAngle.toFixed(2)}°, PIXEL = ${row.code} DN, Th = ${row.temperature.toFixed(1)} °C. The plot spans a full 360° of shutter-closing angles.`,false);
  }
  const fit=inferNativeStokes(rows,summary.calibration,darkFrame);
  summary.fit=fit;
  summary.method='Manually select a visible CCD cell and read its calibrated u/v; decode native DN/exposure/dark/Th; integrate the calibrated graded D/Q/A response over this cell and actual angular travel; solve four source Stokes combinations and normalize.';
  yield camera.hit('motor','press');yield wait(2);yield wait(2);
  yield* photo('rr-harmonics','Wait for the rotor to stop in HOLD. The plot retains 24 frames. The list gives the closing angle and selected pixel code for the last 6 frames.');
  const [s1,s2,s3]=fit.normalized.map(x=>Number(x.toFixed(5)));
  note('rr-result','Use the CCD controller’s stored readings to calculate the normalized Stokes parameters and submit them.',true,6);
  yield {action:'answer',s1,s2,s3};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
