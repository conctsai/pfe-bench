import {referenceTools} from '../shared/bench-metrology.js';
import {meterView,valveView,chamberView} from './geometry.js';
import {speedFromTriplet} from './physics.js';

export function createPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,front,wait}=referenceTools(state,renderer,view);
 // The only metrology input is the same quantized observation painted on the
 // screen/volume plate. No pump parameters, gas state, seed or target is read.
 const display=()=>readDisplay();
 const row=()=>{
  const d=display(),r={timeS:d.timeS,pressurePa:d.pressurePa};
  if(!r || !Number.isFinite(r.pressurePa)) throw Error('In-range recorded pressure required');
  return {...r};
 };
 function* photo(name,caption,pose) {
  yield front();
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* record() { /* An observation is copied to the author's notes. */ }
 function* actions() {
  note('overview','Measure the effective pumping speed at the chamber port at the marked pressure, with V1 fully open and V2 closed.',false,4);
  const plate=display();
  yield* photo('plate',`Nameplate: Total volume of cavity and ports: ${plate.volumeL.toFixed(3)} L; Absolute pressure marked: ${plate.markedPa.toFixed(3)} Pa.`,chamberView(state));
  yield* photo('valve','V1 is a four-turn isolation valve. Turn it clockwise to open. For pumping, fully open V1 and close the fine gas inlet V2.',valveView(state));
  yield front();
  yield camera.hit('valve','turn',-4);
  yield camera.hit('inlet','turn',-4);
  if(!display().pump) yield camera.hit('pump','press');
  yield wait(6); // Also tolerates a retained, initially non-equilibrium gauge.

  // Prepare using ordinary valves and actual pressure feedback, not a reset.
  if(display().pressurePa===null || display().pressurePa>60) {
   yield camera.hit('valve','turn',4);
   for(let i=0;display().pressurePa===null || display().pressurePa>52;i++) {
    if(i===45) throw Error('Pumpdown preparation did not reach measuring band');
    yield wait(2);
   }
   yield camera.hit('valve','turn',-4);
  }
  if(display().pressurePa<42) {
   yield camera.hit('inlet','turn',4);
   for(let i=0;display().pressurePa<45;i++) {
    if(i===40) throw Error('Metering inlet did not reach measuring band');
    yield wait(1);
   }
   yield camera.hit('inlet','turn',-4);
  }
  yield camera.hit('zero','press');
  yield wait(6);
  yield* record(); const isolated0=row();
  yield wait(16);
  yield* record(); const isolated1=row();
  const volume=display().volumeL;
  const gasLoad=volume*(isolated1.pressurePa-isolated0.pressurePa)/(isolated1.timeS-isolated0.timeS);
  summary.readings.push({kind:'isolation',...isolated0},{kind:'isolation',...isolated1});
  yield* photo('background',`V1 Off, V2 Off: Pressure rises slowly. The background gas load is approximately ${gasLoad.toFixed(3)} Pa·L/s, as determined by two time-stamped readings. This value should not be considered zero.`,meterView(state));

  yield front();
  yield camera.hit('zero','press'); // Clock/log only: pressure is not reset.
  yield camera.hit('valve','turn',4);
  const samples=[];
  for(let i=0;i<3;i++) {
   yield wait(8);
   yield* record();
   const r=row();
   if(r.pressurePa<1 || r.pressurePa>100) throw Error('A sample left the engraved speed plateau');
   samples.push(r);summary.readings.push({kind:'Pumping',...r});
  }
  yield* photo('pumpdown',`With the pump valve fully open, wait more than ten gauge time constants. Take three readings 8.00 s apart at the gauge resolution of 0.001 Pa.`,meterView(state));
  const speed=speedFromTriplet(volume,samples);
  const ratio=(samples[1].pressurePa-samples[2].pressurePa)/(samples[0].pressurePa-samples[1].pressurePa);
  summary.readings.push({kind:'Data processing',volumeL:volume,intervalS:8,ratio,gasLoadPaLps:gasLoad,speedLps:speed});
  note('result',`For constant gas load, P(t) = Q/S + A·exp(−St/V). The ratio of consecutive pressure differences is r = ${ratio.toFixed(5)}, giving S = −V·ln(r)/Δt ≈ ${speed.toFixed(3)} L/s. The marked pressure lies on the plateau specified on the nameplate.`,true,6);
  yield {action:'answer',speed};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
