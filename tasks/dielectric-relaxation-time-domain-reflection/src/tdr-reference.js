import {calibrateFixture,fitSample} from './tdr-hardened.js';
import {rawSourceCalibration,rawReceiverCalibration,rawProbeCalibration,rawPartialCalibration,rawSampleInversion} from './tdr-raw-analysis.js';
import {INPUTS} from './tdr-instrument.js';
import {referenceTools} from '../shared/bench-metrology.js';
import {TDR,reflectionView,probeView,trayView,modelView} from './tdr-geometry.js';
import {calibrateProbe,invertPulsePair,slowPulseCheck} from './tdr-analysis.js';

export function createTdrPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const setWidth=T=>turnTo('width',Math.log10(T),()=>Math.log10(readDisplay().widthUs),TDR.widthPitch);
 const setDepth=d=>turnTo('depth',d,()=>readDisplay().targetMm,TDR.mechanics.depthPitch);
 function* photo(name,caption,pose) {
  yield front();note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function reading(medium) {
  const r=readDisplay();
  if(r.status!=='READY'||r.medium!==medium||!Number.isFinite(r.deficitUv)||r.deficitUv<=0)
   throw Error('Pulse reference needs stable, correctly immersed public readings');
  const row={medium:r.medium,widthUs:r.widthUs,incidentMv:r.incidentMv,
   reflectedMv:r.reflectedMv,deficitUv:r.deficitUv,immersionMm:r.immersionMm};
  summary.readings.push(row);return row;
 }
 function* displayMeasurement(name,caption,medium) {
  yield wait(2.4);
  const r=reading(medium);
  yield* photo(name,`${caption}: T=${r.widthUs.toFixed(3)} µs, Vr=${r.reflectedMv.toFixed(4)} mV, D=${r.deficitUv.toFixed(1)} µV`,reflectionView());
  return r;
 }
 function* legacyActions() {
  note('tdr-overview','Dual-mode Time Domain Reflection: Five-rod probe, air/reference liquid calibration, and insulator samples; not the original bridge.',false);
  yield* photo('tdr-rods','Central signal pole and four return rods; first raise them to the air position. The reference surface of the reflective cable has been calibrated.',probeView(state));
  yield front();
  if(!readDisplay().power) yield camera.hit('power','press');
  yield* setDepth(0);
  if(state.depthMm>0) yield wait(state.depthMm/TDR.mechanics.depthSpeed+.1);
  yield* setWidth(.020);
  const air=yield* displayMeasurement('tdr-air','Air pulse is used to identify the background capacitance of the probe and bracket.','AIR');
  yield* photo('tdr-model','Reading Model and Dimensioning: Given reference fluid εr=2.50; sample ε∞=3.40, DC leakage is ignored. First, perform numerical calibration, then inversion.',modelView());
  yield front();
  if(state.trayMm!==0) {yield camera.hit('bath','press');yield wait(2.6);}
  yield* setDepth(82);
  yield wait(2);
  yield* photo('tdr-immersion-motion','The lifting motor moves at a speed of 16 mm/s; the knob sets the value, and the actual immersion length of the rod is still changing.',probeView(state));
  yield wait(3.3);
  yield* photo('tdr-reference-seated','Reaching a 82 mm drop stop: The entire 60 mm rod is immersed in the reference fluid, with the tip of the rod 18 mm from the bottom of the groove.',probeView(state));
  const oil=yield* displayMeasurement('tdr-oil','Reading the reflection amplitude of a known reference fluid with the same short pulse','REF OIL');
  const calibration=calibrateProbe(air,oil);
  if(Math.abs(calibration.calibrationToFiniteModel-1)>.15) throw Error('Probe calibration is inconsistent with its visible rod geometry');
  summary.readings.push({calculation:'AIR / REF crest calibration; numerical five-conductor field model',...calibration});
  yield* photo('tdr-calibrated',`C0=${calibration.vacuumPf.toFixed(3)} pF, Cs=${calibration.strayPf.toFixed(3)} pF are obtained from two calibrated readings; the two-dimensional field model with finite length correction is added.`,modelView());
  yield front();yield* setDepth(0);yield wait(5.2);
  yield camera.hit('bath','press');yield wait(1);
  yield* photo('tdr-tray-motion','Change baths only at the upper stop. The tray moves at 60 mm/s with the probe clear of the cup rim.',trayView());
  yield wait(1.6);
  yield front();yield* setDepth(82);yield wait(5.2);
  yield* photo('tdr-sample','The insulating milk liquid sample has been fully immersed; the boundary conditions are different from those of the original clamping plate or the conductive KCl sample.',probeView(state));
  yield front();yield* setWidth(20);
  const first=yield* displayMeasurement('tdr-short','First pulse width; sampling the reflected amplitude at the incident peak, not the capacitance reading','SAMPLE');
  yield front();yield* setWidth(100);
  const second=yield* displayMeasurement('tdr-long','Second pulse width; same probe and immersion length, polarization has a longer response time.','SAMPLE');
  const fit=invertPulsePair(first,second,calibration);
  const check=slowPulseCheck(first,second,fit.ciPf);
  if(fit.residualUv>.11||Math.abs(fit.tauUs-check.tauUs)>.01*fit.tauUs+.02)
   throw Error('Exact transient fit and independent slow-pulse check disagree');
  summary.readings.push({calculation:'joint forward-model inversion from the TWO measured sample crests',...fit,slowPulseCheckUs:check.tauUs,ratio:check.ratio});
  yield* photo('tdr-verification',`Two reflection amplitudes jointly fitted: τ=${fit.tauUs.toFixed(2)} µs; slow pulse approximate rechecked at ${check.tauUs.toFixed(2)} µs. Dielectric strength is also fitted as an unknown quantity.`,reflectionView());
  note('tdr-result',`Submission time τ≈${fit.tauUs.toFixed(2)} µs; the answer is based on calibrated and publicly available amplitude readings, and the cable flight time or pulse width is not considered as the relaxation time.`,true,5.5);
  yield {action:'answer',tau:fit.tauUs};
 }
 function* hardActions(){
  note('tdr-overview','Joint measurement of true finite rising edge, fixed probe polarization, and sample dielectric response',false);
  yield* photo('tdr-rods','The actual immersion length of the rod determines the geometric factors of the medium.',probeView(state));
  yield* photo('tdr-model','Read the passive circuit and reference liquid specifications. Measure the fixture polarization separately.',modelView());
  yield front();if(!readDisplay().power)yield camera.hit('power','press');
  yield* setDepth(0);yield wait(6);if(readDisplay().trayMm!==0){yield camera.hit('bath','press');yield wait(3);}
  const air=[];for(const T of [.5,3,15,80]){yield front();yield* setWidth(T);air.push(yield* displayMeasurement('air-'+T,'Airborne fixing fixture response','AIR'));}
  const riseUs=readDisplay().rise1090Us/Math.log(9);summary.readings.push({channel:'independent incident edge 10-90',riseUs});
  yield front();yield* setDepth(82);yield wait(6);
  const oil=[];for(const T of [3,80]){yield front();yield* setWidth(T);oil.push(yield* displayMeasurement('oil-'+T,'Known reference fluid response','REF OIL'));}
  const cal=calibrateFixture(air,oil,riseUs);summary.readings.push({calculation:'multi-width independent AIR/REF fixture calibration',...cal});
  yield* photo('tdr-calibrated','Slow response of air multi-width and reference liquid separation C0, fixed capacitance, and fixture',reflectionView());
  yield front();yield* setDepth(0);yield wait(6);yield camera.hit('bath','press');yield wait(3);
  const sample=[];
  for(const depth of [60,82]){
   yield front();yield* setDepth(depth);yield wait(6);
   yield* photo('depth-'+depth,'Actual Rod and Liquid Surface: Verification of Immersion Length',probeView(state));
   for(const T of [8,25,100]){yield front();yield* setWidth(T);const expected=depth===82?'SAMPLE':'PARTIAL SAMPLE';sample.push(yield* displayMeasurement('sample-'+depth+'-'+T,'Sample reflection amplitude',expected));}
  }
  const fit=fitSample(sample,cal);if(fit.residual>.00001)throw Error('Sample transient fit inconsistent');
  const partial=fitSample(sample.slice(0,3),cal),full=fitSample(sample.slice(3),cal);
  if(Math.abs(partial.tauUs-full.tauUs)>.03*fit.tauUs)throw Error('Independent immersion check failed');
  summary.readings.push({calculation:'joint sample inversion with depth cross-check',...fit,partialTauUs:partial.tauUs,fullTauUs:full.tauUs});
  note('tdr-result',`Reference measurement to remove fixture polarization and rising edge; both depths together give τ=${fit.tauUs.toFixed(3)} µs`,true,6);
  yield {action:'answer',tau:fit.tauUs};
 }
 function* minimalActions(){
  note('raw-overview','Manual source, receiver, fixture and immersion measurements',false);
  yield* photo('raw-probe','Actual probe and liquid surface',probeView({depthMm:readDisplay().descentMm}));
  yield* photo('raw-standard','Marked physical capacitor standard',TDR.standardView);
  const screenPose={target:[360,25,139],horizontal:0,vertical:83,zoom:2.1};
  function* panel(){yield front();yield camera.lookAt(screenPose.target,0,83,2.1);}
  yield* panel();if(!readDisplay().power)yield camera.hit('power','press');
  yield* setDepth(0);yield wait(6);
  if(readDisplay().trayMm!==0){yield camera.hit('bath','press');yield wait(3);}
  function* setInput(input) {
   
   yield* turnTo('input',INPUTS.indexOf(input),()=>INPUTS.indexOf(readDisplay().input),2);
  }
  function* acquire(T,medium,name,depthMm=0) {
   yield* setWidth(T);yield camera.hit('trigger','press');yield wait(.02);
   const points=[];
   for(const ratio of [-.1,.5,1,1.5,2.5]) {
    yield* turnTo('cursor',ratio,()=>readDisplay().cursor.timeUs/readDisplay().captureWidthUs,.5);
    const r=readDisplay(),q=r.cursor;
    if(q.bridgeUv===null||r.captureInput!==r.input)throw Error('Missing manually triggered input trace');
    if(r.medium!==medium)throw Error('Unexpected physical bath or depth');
    points.push({timeUs:q.timeUs,incidentMv:q.incidentMv,bridgeUv:q.bridgeUv});note(name+'-cursor-'+ratio,`Manual cursor: t=${q.timeUs.toFixed(4)} µs, A=${q.incidentMv.toFixed(2)} mV, U=${q.bridgeUv.toFixed(1)} µV`,false);
   }
   const r=readDisplay(),baseline=points[0].bridgeUv;
   summary.readings.push({name,input:r.input,medium,widthUs:r.captureWidthUs,depthMm,rawCursorReadings:points});
   return points.slice(1).map(q=>({input:r.input,medium,depthMm,widthUs:r.captureWidthUs,timeUs:q.timeUs,value:q.bridgeUv-baseline,incidentMv:q.incidentMv}));
  }
  const receiverRows=[];
  for(const input of ['ZERO','STANDARD']) {
   yield* setInput(input);
   for(const T of [.5,3,15])receiverRows.push(...yield* acquire(T,'AIR',input.toLowerCase()+'-'+T));
  }
  const sourceRows=receiverRows.map(r=>({...r,value:r.incidentMv}));
  const receiver=rawReceiverCalibration(receiverRows,rawSourceCalibration(sourceRows));
  if(receiver.residualUv>2)throw Error('Receiver calibration is inconsistent with visible raw readings');
  yield* setInput('PROBE');
  const fixture=[];
  for(const T of [.5,3,15,80])fixture.push(...yield* acquire(T,'AIR','air-'+T));
  yield* setDepth(82);yield wait(6);
  for(const T of [.5,3,15,80])fixture.push(...yield* acquire(T,'REF OIL','oil-full-'+T,82));
  let cal=rawProbeCalibration(fixture,receiver);
  yield* setDepth(60);yield wait(6);
  const partial=[];
  for(const T of [.5,3,15])partial.push(...yield* acquire(T,'PARTIAL REF OIL','oil-partial-'+T,60));
  cal=rawPartialCalibration(partial,cal);
  summary.readings.push({calculation:'Public ZERO, STANDARD, AIR and two REF depths',...cal});
  yield* setDepth(0);yield wait(6);yield camera.hit('bath','press');yield wait(3);
  const sample=[];
  for(const depth of [60,82]) {
   yield* setDepth(depth);yield wait(6);
   yield* photo('depth-'+depth,'Actual wetted rods and displaced liquid surface',probeView({depthMm:readDisplay().descentMm}));yield* panel();
   for(const T of [.5,3,8,25,100])sample.push(...yield* acquire(T,depth===82?'SAMPLE':'PARTIAL SAMPLE','sample-'+depth+'-'+T,depth));
  }
  const fit=rawSampleInversion(sample,cal);
  if(fit.residualUv>2)throw Error('Sample waveform does not match independent receiver and fixture references');
  if(Math.abs(fit.partialDeltaPF/fit.fullDeltaPF-cal.partialFraction)>.05)throw Error('Independent immersion consistency check failed');
  summary.readings.push({calculation:'Joint raw waveform inversion, independent depth strengths',...fit});
  note('raw-result',`Raw-channel inference: tau=${fit.tauUs.toFixed(3)} µs`,true,6);
  yield {action:'answer',tau:fit.tauUs};
 }
 const iterator=state.minimal?minimalActions():(state.hardening?hardActions():legacyActions());return {next:()=>iterator.next().value??null};
}
