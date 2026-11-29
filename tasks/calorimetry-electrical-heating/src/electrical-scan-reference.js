// Spatial sampling with the ONE native Pt display. No private conductivity,
// node temperatures, energy/loss counters, material identity, or target input.
import {referenceTools} from '../shared/bench-metrology.js';
import {massView,calibrationView,specimenView,meterView} from './electrical-geometry.js';
import {scanDepths,estimateSpatialElectrical} from './spatial-estimator.js';
const survey={target:[-6,-151,96],horizontal:0,vertical:8,zoom:1.78};
export function createElectricalScanPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view),rows=[],stations=[];
 note('es-overview','Electric work and heat initial state: real feed, split insulation cover, single branch local Pt thermometer; X net mass is weighed separately.',false,4);
 const pose=v=>camera.lookAt(v.target,v.horizontal,v.vertical,v.zoom);
 const command=(id,to)=>turnTo(id,to,()=>readDisplay().drive[id].target,5);
 function record() {const r=readDisplay(),row={t:r.t,T:r.T,V:r.V,I:r.I,heatingTime:r.heatingTime,off:!r.output,depth:r.drive.probe.position};rows.push(row);return row;}
 function* photo(name,caption,v) {yield front();note(name,caption);yield pose(v);}
 function* actions() {
  yield front();const roomNative=readDisplay().ambient;if(readDisplay().output)yield camera.hit('output','press');
  yield* photo('es-mass','The net reading on Tian Pingyuan is only calculated for sample X; the insert is supported by an independent gantry structure.',massView());
  const mass=readDisplay().mass;
  yield front();yield pose(survey);yield* command('probe',0);yield* command('heater',0);
  for(let j=0;j<40;j++)yield wait(30);
  yield* photo('es-room-reading','Read the same Pt probe at room temperature and compare it with the independent room thermometer.',meterView());
  const freeProbe=readDisplay().T;
  summary.readings.push({kind:'free probe and room',probe:freeProbe,room:roomNative});
  yield* photo('es-calibration','Calibration heat capacity, dimensions of the cylinder and blind hole, sensitive length at the Pt end; these are geometric and calibration data, not answers for the sample.',calibrationView());
  const cert=readDisplay(),inputs={mass,heaterCapacity:cert.heaterCapacity,probeCapacity:cert.probeCapacity,ambient:freeProbe,geometry:cert.calibration};
  summary.readings.push({kind:'calibration',...inputs});const depths=scanDepths(inputs.geometry);
  yield front();yield pose(survey);
  yield* command('jacket',55);yield* command('heater',58);yield* command('probe',depths[0]);
  yield* turnTo('voltage',18,()=>readDisplay().voltageSet,1);
  yield* photo('es-contact','The clamping and feeding commands have been issued, but this frame remains in its original position. The movement is only advancing during the wait period.',specimenView());
  for(let i=0;i<6;i++)yield wait(2);
  yield front();yield pose(survey);yield camera.hit('resetClock','press');yield camera.hit('clock','press');
  record();
  function* station(n) {
   const id=n%4;yield* command('probe',depths[id]);
   yield wait(6);record();
   const r=readDisplay();if(Math.abs(r.drive.probe.position-depths[id])>.11)throw Error('Unfinished public probe travel');
   stations.push({station:id,t:r.t,T:r.T,depth:r.drive.probe.position});
  }
  note('es-baseline','Power off for end depth scanning, record the unheated baseline; at each temperature, take actual readings from the same Pt bulb after movement.',false,4);
  for(let n=0;n<4;n++)yield* station(n);
  yield* photo('es-initial','At the end of the first scan, record the local temperature, room temperature, and elapsed time. Each probe reading applies to its own position.',meterView());
  yield front();yield pose(survey);yield camera.hit('output','press');record();
  for(let n=4;n<28;n++) {
   yield* station(n);
   if(n===15){yield* photo('es-powered-reading','Record the terminal voltage, current, and Pt temperature during heating. Integrate terminal power VI over the stopwatch times to find the energy supplied.',meterView());yield front();yield pose(survey);}
  }
  note('es-switch-off','After actual power-on for 144 seconds, the power is cut off. The system continues to scan different depths, allowing for the self-reallocation of heat storage between radial and axial directions.');yield camera.hit('output','press');record();
  for(let n=28;n<52;n++) {
   yield* station(n);
   if(n===31){yield* photo('es-relaxing','After power failure, local readings are still changing; thermal relaxation and indoor heat dissipation occur simultaneously.',meterView());yield front();yield pose(survey);}
  }
  const fit=estimateSpatialElectrical(rows,stations,inputs);
  summary.readings.push(...rows.map(r=>({kind:'time-series',...r})),...stations.map(r=>({kind:'depth sample',...r})));
  summary.calculation={...fit,inputs};
  yield* photo('es-settled','Align the readings at each depth by time. Check the last two cooling slopes and the remaining axial temperature difference.',meterView());
  yield camera.hit('clock','press');
  note('es-result','Spatial sampling, integrated terminal power, and a cooling correction give c_X ≈ '+fit.c.toFixed(2)+' J/(kg K) after subtracting the calibrated additional heat capacity.',true,6);
  yield {action:'answer',c:Number(fit.c.toFixed(2))};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
