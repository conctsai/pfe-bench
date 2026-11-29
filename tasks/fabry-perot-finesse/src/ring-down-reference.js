import {referenceTools} from '../shared/bench-metrology.js';
import {RD,rdScopeView,rdOpticsView,rdLengthView,rdControlsView} from './ring-down-geometry.js';

// Observations are front-panel ADC digits and integer raster positions only.
// No import of the optical model, loss coefficients, seed, lifetime or oracle.
export function createRingDownPolicy(state,renderer,view,read){
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const ranges={tune:RD.tune,traverse:RD.traverse,cursor:RD.cursor,timebase:RD.timebase,trigger:RD.trigger};
 const value=id=>{const r=read();return ({tune:r.tuneV,traverse:r.traverseSetMm,cursor:r.cursor.tUs,timebase:r.timebaseIndex,trigger:r.triggerV})[id];};
 const snap=(id,v)=>{const g=ranges[id];return Math.round(Math.max(g.min,Math.min(g.max,v))/g.quantum)*g.quantum;};
 const set=(id,v)=>turnTo(id,snap(id,v),()=>value(id),ranges[id].pitch);
 function* photo(name,caption,pose=rdScopeView()){
  yield front();note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* traverseTo(mm){
  const target=snap('traverse',mm),distance=Math.abs(target-read().encoderMm);
  yield* set('traverse',target);yield wait(distance/RD.traverse.speedMmS+.08);
 }
 function* fiducial(name){
  const mark=read().lengthImage.marks.find(m=>m.name===name);
  yield* traverseTo(mark.column/RD.ruler.width*RD.ruler.spanMm);
  const near=read().lengthImage.reticle;
  if(near?.name!==name)throw Error('The mirror fiducial is not in the travelling microscope');
  yield* traverseTo(read().encoderMm+near.offsetPixels/RD.ruler.reticlePxPerMm);
  const r=read();if(r.lengthImage.reticle?.name!==name||Math.abs(r.lengthImage.reticle.offsetPixels)>3)throw Error('Fiducial coincidence not resolved');
  const reading={kind:'fiducial',name,encoderMm:r.encoderMm,reticlePixelOffset:r.lengthImage.reticle.offsetPixels};
  summary.readings.push(reading);return reading.encoderMm;
 }
 function* tuneTrial(v){
  yield* set('tune',v);yield wait(.30);
  const r=read();summary.readings.push({kind:'manualTuningTrial',biasV:r.tuneV,volts:r.liveV});
  return {v:r.tuneV,volts:r.liveV};
 }
 function* cursor(t){yield* set('cursor',t);return {...read().cursor};}
 function* actions(){
  note('rd-overview','For cavity ring-down, measure mirror spacing and the exponential decay of light intensity independently. Derive the lifetime from the trace.',false);
  yield* photo('rd-optics','A 1064 nm single-mode light is injected into a stable spherical mirror cavity about half a meter in diameter. A dual electro-optic switch, an InGaAs receiver, and a storage oscilloscope constitute the time-domain instrument. The red line only indicates the invisible infrared mode field.',rdOpticsView());
  yield front();const x1=yield* fiducial('M1');
  yield* photo('rd-length-m1','Move the noncontact microscope until the M1 mark coincides with the crosshair. Encoder x₁ = '+x1.toFixed(1)+' mm.',rdLengthView());
  yield front();const x2=yield* fiducial('M2'),lengthMm=x2-x1;
  const rtUs=2*RD.n*lengthMm/RD.cMmUs,fsrMHz=1/rtUs;
  summary.readings.push({kind:'lengthCalibration',lengthMm,refractiveIndex:RD.n,fsrMHz});
  yield* photo('rd-length-m2','At M2 alignment, x₂ = '+x2.toFixed(1)+' mm; L = '+lengthMm.toFixed(1)+' mm. The independent estimate from c/(2nL) gives FSR ≈ '+fsrMHz.toFixed(2)+' MHz without using the unknown coating properties.',rdLengthView());
  yield front();if(read().driveOn)yield camera.hit('drive','press');yield wait(.2);
  const dark=read().liveV;summary.readings.push({kind:'baseline',volts:dark});
  yield* photo('rd-baseline','Switch off the drive and wait for the field to decay. The measured baseline is '+dark.toFixed(3)+' V. The residual injection at 60 dB attenuation is below the 1 mV resolution.',rdControlsView());
  yield front();yield camera.hit('drive','press');yield wait(.30);
  yield* photo('rd-injection','After the drive is turned on, optimization has not yet been performed. The knob only displays the fine drive voltage; observe the actual PD voltage and adjust the cavity manually point by point, without using the preset resonance position.',rdControlsView());
  yield front();let best={v:read().tuneV,volts:read().liveV};
  for(let i=0;i<=20;i++){
   const trial=yield* tuneTrial(RD.tune.min+i*(RD.tune.max-RD.tune.min)/20);
   if(trial.volts>best.volts)best=trial;
  }
  for(const step of [.02,.005,.001]){
   const center=best.v;
   for(const offset of [-2,-1,0,1,2]){const trial=yield* tuneTrial(center+offset*step);if(trial.volts>best.volts)best=trial;}
  }
  yield* set('tune',best.v);yield wait(.30);
  summary.readings.push({kind:'resonantInjection',biasV:read().tuneV,volts:read().liveV});
  yield* photo('rd-tuned','Compare steady transmission voltages to locate the peak manually. Bias = '+read().tuneV.toFixed(3)+' V, PD '+read().liveV.toFixed(3)+' V. The cavity field builds through the input coupling.',rdControlsView());
  yield front();yield* set('timebase',0);yield* set('trigger',.5);
  yield camera.hit('arm','press');yield wait(.001);
  yield* photo('rd-armed','Arm the oscilloscope at 0.25 µs/div. It waits for the CH2 falling edge. The laser stays on until switched off manually.');
  yield front();yield camera.hit('drive','press');yield wait(.000000020);
  yield* photo('rd-trigger','Advance just 20 ns after switch-off. CH2 must cross 0.50 V to trigger. Acquisition is still in progress as the receiver and cavity field respond.');
  yield front();yield wait(.000005);const edge=yield* cursor(.03);
  summary.readings.push({kind:'switchTransient',...edge});
  yield* photo('rd-switch','Saved fast time-domain records: EOM field time constant is 20 ns, and CH1 receiver time constant is approximately 16 ns. The initial bending cannot be considered as a pure exponential lifetime; CH2 is a shut-off monitoring, not the intracavity light intensity.');
  // A second physical buildup and extinction, with a longer calibrated timebase.
  yield front();yield camera.hit('drive','press');yield wait(.0001);yield* set('timebase',3);
  yield camera.hit('arm','press');yield wait(.001);yield camera.hit('drive','press');yield wait(.000050);
  yield* photo('rd-stored','Re-injection, ARM, save long-term records after shutdown: 2.00 µs/div, 20 ns/sample. Yellow represents the voltage corresponding to the transmitted light intensity, and blue indicates the finite shutdown. Moving the cursor or waiting does not alter the recorded data.');
  const points=[];
  yield front();
  for(const t of [.4,.9,1.4,1.9,2.4,2.9,3.4]){
   const p=yield* cursor(t);if(p.volts===null||p.volts-dark<.020)throw Error('Stored decay has insufficient measured signal');
   points.push(p);summary.readings.push({kind:'decayCursor',...p,baselineV:dark});
   if(points.length===1){yield* photo('rd-tail-start','After the switching and detector transients, read the tail starting at t₁ = '+p.tUs.toFixed(2)+' µs, U₁ = '+p.volts.toFixed(3)+' V and subtract the measured dark baseline.');yield front();}
  }
  const n=points.length,mt=points.reduce((s,p)=>s+p.tUs,0)/n,my=points.reduce((s,p)=>s+Math.log(p.volts-dark),0)/n;
  const slope=points.reduce((s,p)=>s+(p.tUs-mt)*(Math.log(p.volts-dark)-my),0)/points.reduce((s,p)=>s+(p.tUs-mt)**2,0);
  const tauI=-1/slope,exact=Math.PI/(2*Math.asin(Math.sinh(rtUs/(4*tauI)))),finesse=Math.round(exact);
  summary.readings.push({kind:'logIntensityFit',points:n,tauIntensityUs:tauI,roundTripUs:rtUs,fsrMHz,finesse});
  yield* photo('rd-tail-end','Final point t = '+points.at(-1).tUs.toFixed(2)+' µs, U = '+points.at(-1).volts.toFixed(3)+' V. Fitting ln(U−U_dark) to seven cursor readings gives an intensity lifetime τI ≈ '+tauI.toFixed(3)+' µs. The field-amplitude lifetime is 2τI.');
  note('rd-result','FSR ≈ '+fsrMHz.toFixed(2)+' MHz. F = π/[2 asin(sinh(T_roundtrip/(4τI)))] ≈ '+finesse+' (dimensionless). At high finesse, F approaches 2π·FSR·τI. The finite-finesse correction uses the Airy linewidth at half maximum.',true,7);
  yield {action:'answer',finesse};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
