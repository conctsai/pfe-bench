import {referenceTools} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {bridgeView,sourceView,fixtureView,calibrationView} from './render.js';

export function createPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 // Positions are obtained from the quantized frequency counter, not a target.
 const setFrequency=f=>turnTo('frequency',Math.log10(f),
  ()=>Math.log10(readDisplay().fKHz),G.logPitch);
 const read=()=>{
  const d=readDisplay();
  if(d.status!=='READY'||d.overload||![d.fKHz,d.capacitancePf,d.conductanceNS].every(Number.isFinite))
   throw Error('Reference procedure requires the bridge reader to be seated, stable, and not overloaded.');
  return {fKHz:d.fKHz,CpPf:d.capacitancePf,GpNS:d.conductanceNS};
 };
 function* photo(name,caption,pose) {
  yield front();
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* measure(f,name,caption) {
  yield front();
  yield* setFrequency(f);
  yield wait(2.4);
  const d=read(); summary.readings.push(d);
  yield* photo(name,`${caption}: ${d.fKHz.toFixed(3)} kHz, Cp = ${d.CpPf.toFixed(2)} pF, Gp = ${d.GpNS.toFixed(1)} nS`,bridgeView(state));
  return d;
 }
 function* actions() {
  note('overview','Dielectric spectrum: measuring a single relaxation time from the frequency response of energy storage and loss',false);
  yield* photo('fixture','Identify the specimen, upper electrode guard ring, and lifting screw; first check the contact status.',fixtureView(state));
  yield front();
  if(!readDisplay().power) yield camera.hit('power','press');
  yield camera.hit('lift','turn',20);
  yield wait(2.4);
  yield* photo('seated','Sit in a clockwise direction until reaching the mechanical stop; the electrode must not be pressed into the specimen.',fixtureView(state));
  yield* photo('calibration','View the nameplate: contact state passive equivalent circuit, geometric dimensions, parasitic capacitance, range division and rated excitation.',calibrationView(state));
  const a=yield* measure(2,'low','First frequency point: Record the energy storage capacitance and parallel conductance');
  yield* photo('source','Verify the true frequency meter and small signal excitation; the frequency knob changes half a ten-octave step per turn.',sourceView(state));
  const b=yield* measure(4,'middle','Frequency doubling, wait for the integration reading to stabilize.');
  const c=yield* measure(8,'high','doubling again; energy storage decreases while loss of conductivity increases');
  // Both estimates use only the numbers printed on the bridge LCD.
  const R=(a.CpPf-b.CpPf)/(b.CpPf-c.CpPf);
  const u2=(4*R-1)/(16-4*R);
  const tauStorageUs=Math.sqrt(u2)/(2*Math.PI*a.fKHz*1000)*1e6;
  // For one Debye branch, ΔGp = -ΔCp / tau. Constant leak and stray cancel.
  const tauLossUs=1000*(a.CpPf-c.CpPf)/(c.GpNS-a.GpNS);
  if(!(u2>0)||!Number.isFinite(tauLossUs)||tauLossUs<=0||
   Math.abs(tauStorageUs-tauLossUs)>.03*tauLossUs)
   throw Error('The cross-checks of energy storage and loss in quantitative readings are inconsistent.');
  summary.readings.push({calculation:'Calculation Based on Screen Readings Only',R,tauStorageUs,tauLossUs});
  yield* photo('verification',`The three-point stored-energy method gives ${tauStorageUs.toFixed(2)} µs. Differencing capacitance and conductance gives ${tauLossUs.toFixed(2)} µs and cancels constant leakage and parasitic capacitance.`,bridgeView(state));
  note('result',`The relaxation time τ ≈ ${tauLossUs.toFixed(2)} µs is submitted; the total loss peak is not considered as a relaxation peak.`,true,5.5);
  yield {action:'answer',tau:tauLossUs};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
