// State-assisted targeting ONLY. All numerical inputs below are the rounded
// native balance, certificate, terminal meters, Pt display and stopwatch.
import {referenceTools} from '../shared/bench-metrology.js';
import {G,meterView,specimenView,massView,calibrationView,driveView} from './electrical-geometry.js';
import {estimateElectrical} from './electrical-physics.js';
import {createElectricalScanPolicy} from './electrical-scan-reference.js';

export function createElectricalPolicy(state,renderer,view,readDisplay) {
 if(readDisplay().calibration.sensor==='tip')return createElectricalScanPolicy(state,renderer,view,readDisplay);
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 note('eh-overview','Quantitative heating of drilling specimens with electrical energy; weighing, inserting a probe, heating, and then observing cooling after powering off.',false,4);
 const rows=[];
 const command=(id,to)=>turnTo(id,to,()=>readDisplay().drive[id].target,G.feedPitch);
 function* photo(name,caption,pose) {
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function record() {
  const r=readDisplay(),row={t:r.t,T:r.T,V:r.V,I:r.I,heatingTime:r.heatingTime,off:!r.output};
  rows.push(row);return row;
 }
 function* actions() {
  yield front();const roomNative=readDisplay().ambient;
  if(readDisplay().output)yield camera.hit('output','press');
  yield camera.lookAt(driveView().target,0,14,driveView().zoom);
  yield* command('heater',0);yield* command('probe',0);yield* command('jacket',0);
  for(let i=0;i<6;i++)yield wait(2);
  yield front();
  yield* photo('eh-mass','Net mass of the balance: Only sample X; the support has been tared, and the insert is supported by an independent bracket.',massView());
  const mass=readDisplay().mass;summary.readings.push({kind:'balance',massKg:mass});
  yield front();
  yield* photo('eh-addenda','Calibrating the electrothermal device at 12.0 J/K and the Pt probe at 1.8 J/K, without considering them as part of the sample mass.',calibrationView());
  const cert=readDisplay();
  const inputs={mass,heaterCapacity:cert.heaterCapacity,probeCapacity:cert.probeCapacity,ambient:roomNative};
  summary.readings.push({kind:'calibration',...inputs});
  yield front();yield camera.lookAt(driveView().target,0,14,driveView().zoom);
  yield* command('jacket',55);yield* command('heater',58);yield* command('probe',58);
  yield front();
  yield* photo('eh-inserting','The electric feed moves at a real-time speed; double-hole guidance, hole-bottom limit, and the insulation cover closes from both sides.',specimenView());
  for(let i=0;i<6;i++)yield wait(2);
  yield front();
  yield* photo('eh-contact','Inserting depth: 50 mm. The probe is in thermal contact with the sample. Wait for a while, then record the initial temperature.',driveView());
  yield front();
  yield* photo('eh-initial','Record the initial temperature and room temperature; the voltage and current readings are taken from the actual terminals of the electric heater, not from the knob settings.',meterView());
  yield* turnTo('voltage',15,()=>readDisplay().voltageSet,G.voltagePitch);
  yield camera.hit('resetClock','press');yield camera.hit('clock','press');
  yield camera.hit('output','press');record();
  for(let i=0;i<120;i++) {
   yield wait(2);const r=record();
   if(i===59)note('eh-heating','Power on for '+r.heatingTime.toFixed(2)+' s: '+r.V.toFixed(2)+' V, '+r.I.toFixed(3)+' A, '+r.T.toFixed(2)+' °C. Record the readings every 2 s and integrate VI.',false,4);
  }
  const endHeating=readDisplay();summary.readings.push({kind:'power-off boundary',...endHeating});
  note('eh-switch-off','After 240 s, switch off the power. The heater timer holds its reading while the separate stopwatch keeps running. Observe the cooling curve.',true,4);
  yield camera.hit('output','press');record();
  for(let i=0;i<50;i++) {
   yield wait(2);record();
   if(i===9)note('eh-relaxation','After power is cut off, the electrothermal device and the probe initially approach the same temperature with the sample; the early relaxation phase is discarded to fit the cooling rate.',false,4);
  }
  const fit=estimateElectrical(rows,inputs);
  summary.readings.push(...rows.map(r=>({kind:'time-series',...r})));
  summary.calculation={...fit,massKg:mass,addenda_J_per_K:inputs.heaterCapacity+inputs.probeCapacity};
  note('eh-cooling','After 100 s of cooling with the power off, estimate k from the late-time slope of ln(T−T_room). Measured energy = '+fit.Q.toFixed(1)+' J and cooling correction = '+fit.correction.toFixed(3)+' K.',false,4.5);
  yield camera.hit('clock','press');
  note('eh-result','C_total = ∫VI dt / [ΔT + k∫(T−T_room)dt]. Subtract 13.8 J/K and divide by the net mass to obtain c_X ≈ '+fit.c.toFixed(2)+' J/(kg K).',true,6);
  yield {action:'answer',c:Number(fit.c.toFixed(2))};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
