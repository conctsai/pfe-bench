import {referenceTools} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {sourceView,buttonView,meterView,calibrationView,crystalView,detectorView} from './render.js';

export function createPolicy(state,renderer,view,read) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const setFrequency=f=>turnTo('frequency',f,()=>read().frequencyMHz,G.frequency.pitch);
 const setPower=p=>turnTo('amplitude',p,()=>read().setPowerW,G.amplitude.pitch);
 function* select(order) {
  for(let i=0;read().order!==order;i++) {
   if(i===3) throw Error('Order selector did not respond');
   yield camera.hit('order','press');
  }
 }
 function reading() {
  const d=read();
  if(d.status!=='OK'||d.xMm===null) throw Error('CCD peak is not measurable');
  // Explicit whitelist: only numbers actually printed on the instrument LCD.
  return {frequencyMHz:d.frequencyMHz,order:d.order,xMm:d.xMm,
   intensityMw:d.intensityMw,wavelengthNm:d.wavelengthNm,distanceMm:d.distanceMm};
 }
 function* photo(name,caption,pose) {
  yield front();
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* actions() {
  note('overview','Measure the acoustic wave speed in the crystal from RF frequency and first-order spot displacement.',false,4);
  yield* photo('calibration','Read the vacuum wavelength λ₀ and air path length L from the nameplate. The two setups have different calibrations.',calibrationView(state));
  yield* photo('crystal','Inspect the transparent crystal, transverse transducer, and calibrated optical path. The effective crystal thickness is 0.10 mm.',crystalView(state));
  yield front();
  if(read().rf) {yield camera.hit('rf','press');yield wait(1.8);}
  if(read().laser)yield camera.hit('laser','press');
  // Exercise both real end stops with RF disabled. These are public encoder
  // settings, not an inspection of the mechanical report or the specimen.
  yield* setFrequency(G.frequency.min);yield* setPower(G.amplitude.min);
  yield* photo('lowstop','With RF off, check the lower limits of 30.00 MHz and 0.00 W.',sourceView(state));
  // The source closeup leaves both encoder surfaces visible for real hits.
  yield* setFrequency(G.frequency.max);yield* setPower(G.amplitude.max);
  yield* photo('highstop','Check the upper limits of 90.00 MHz and 1.60 W. The two controls span 12 and 16 turns, respectively. RF remains off.',sourceView(state));
  yield front();
  yield camera.hit('laser','press');
  yield* photo('button','The laser button travels 0.60 mm in its guide. After a wait, it springs back while the output state persists.',buttonView(state));
  yield front();
  yield* select(0);
  yield wait(1.8);
  const zero=reading();summary.readings.push(zero);
  yield* photo('zero',`With RF off, read the zeroth-order position x₀ = ${zero.xMm.toFixed(2)} mm. Record the vacuum wavelength and the distance from crystal exit to detector.`,meterView(state));
  yield front();
  yield* setPower(.64);yield* setFrequency(42);
  yield camera.hit('rf','press');yield wait(1.8);
  yield* photo('drive','Switch on RF at 42.00 MHz and 0.64 W. Power changes the intensity of each order while the diffraction angle stays fixed.',sourceView(state));
  yield front();yield* select(1);
  const rows=[];
  for(const [i,f] of [42,64,84].entries()) {
   if(i) {yield front();yield* setFrequency(f);yield wait(.6);}
   const d=reading();rows.push(d);summary.readings.push(d);
   yield* photo('point'+(i+1),`Measurement ${i+1} at f = ${d.frequencyMHz.toFixed(2)} MHz. The first-order spot is at x₊₁ = ${d.xMm.toFixed(2)} mm.`,meterView(state));
   if(i===0)yield* photo('pattern','Inspect the zeroth- and first-order spots on the detector. Its scale is in millimeters. The monitor shows the same CCD intensity profile.',detectorView(state));
  }
  let ff=0,fs=0;
  for(const d of rows) {
   const dx=d.xMm-zero.xMm,f=d.frequencyMHz*1e6;
   const sinTheta=dx/Math.hypot(d.distanceMm,dx);
   ff+=f*f;fs+=f*sinTheta;
  }
  const speed=zero.wavelengthNm*1e-9*ff/fs;
  note('result',`Compute sinθ = (x₊₁−x₀)/√(L²+(x₊₁−x₀)²) and fit its slope against f. The external angle gives an acoustic speed of about ${speed.toFixed(0)} m/s without an additional refractive-index factor.`,true,6);
  yield {action:'answer',speed};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
