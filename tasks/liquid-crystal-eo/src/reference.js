import {referenceTools} from '../shared/bench-metrology.js';
import {G,meterView,opticsView,detectorView,constantsView,inputView,calibrationView,receiverView,couplingView,housingSupportView,railSupportView} from './geometry.js';
import {fitDriver,predictedBlank,calibratedCellRMS,generatorForCellRMS,fitPhotovoltaic,photoFromReading} from './calibration.js';

export function createPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const read=()=>readDisplay(),roundV=v=>Number((Math.round(v/.001)*.001).toFixed(3));
 const setV=v=>turnTo('drive',roundV(v),()=>read().setV,.5);
 const setA=a=>turnTo('analyzer',Math.round(a*10)/10,()=>read().angleDeg,15);
 function* photo(name,caption,pose=meterView(state)) {
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
  if(name==='coupling'||name==='detector') {
   // A second ordinary look focuses the now-visible plate after raising the
   // viewing angle; the first look may legitimately hit the housing instead.
   note(name+'-detail',caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
  }
 }
 function observed(kind) {
  const r=read();
  if(!r.power||r.overload||!Number.isFinite(r.outputMV)||!Number.isFinite(r.voltageV))throw Error('Valid instrument readings required');
  const row={kind,generatorV:r.voltageV,A:r.angleDeg,outputMV:r.outputMV,shutterOpen:r.shutterOpen};
  summary.readings.push(row);return row;
 }
 function* blank(v,kind) {
  if(read().shutterOpen)yield camera.hit('shutter','press');
  yield* setV(v);yield wait(20);return observed(kind);
 }
 function* pulse(v,a,kind) {
  if(read().shutterOpen)yield camera.hit('shutter','press');
  yield* setA(a);yield* setV(v);yield wait(20);
  const blankMV=read().outputMV;
  yield camera.hit('shutter','press');yield wait(.300);
  const row=observed(kind);Object.assign(row,{elapsedS:.300,blankMV});return row;
 }
 function* measure(v,kind,fit,load) {
  const row=yield* pulse(v,0,kind);return {...row,...photoFromReading(row,fit,load)};
 }
 const interpolate=(l,h,t)=>l.generatorV+(h.generatorV-l.generatorV)*Math.max(0,Math.min(1,(t-l.currentUA)/(h.currentUA-l.currentUA)));
 function* actions() {
  note('overview','Liquid crystal cell, polarizer, rear receiver window, and AC-coupled photovoltaic detector',false);
  yield* photo('housing-support','Controller stand and base contact',housingSupportView(state));yield front();
  if(state.variant==='bench') {yield* photo('rail-support','Optical rail support and base contact',railSupportView(state));yield front();}
  yield* photo('optics','The analyzer follows the liquid-crystal cell. The RX window and photovoltaic detector are downstream.',opticsView(state));yield front();
  yield* photo('detector','Silicon Photovoltaic Detector, Load Buffer, and PV/RL/BUF/RC Identifier',detectorView(state));yield front();
  yield* photo('constants','Definition of Nameplate: Actual A parallel to P, finite CELL 0/8 V optical endpoint',constantsView(state));yield front();
  yield* photo('input','CELL Calibration Capacitance and downstream virtual ground summation input',inputView(state));yield front();
  yield* photo('calibration','DC response and measured calibration pairs for the logarithmic front end',calibrationView(state));yield front();
  yield* photo('receiver','Rear receiver window transmission, photovoltaic load, and circuit labels',receiverView(state));yield front();
  yield* photo('coupling','Optical Signal AC Coupling Circuit and RC/Mean Square Detector Time Constant Placards',couplingView(state));yield front();
  if(!read().power)yield camera.hit('power','press');
  const zero=yield* blank(0,'Dark background at zero drive');
  yield* photo('dark0',`Light-blocking GEN ${zero.generatorV.toFixed(3)} V, ${zero.outputMV.toFixed(3)} mV RMS`);yield front();
  const low=yield* blank(.75,'Low amplitude light blocking calibration'),middle=yield* blank(2,'Blocked-light calibration in the transition region'),high=yield* blank(8,'High amplitude light shielding calibration');
  yield* photo('driver-high',`Light-blocking GEN ${high.generatorV.toFixed(3)} V, ${high.outputMV.toFixed(3)} mV RMS`);yield front();
  const fit=fitDriver(zero,low,middle,high),check=yield* blank(4,'Independent drive check');
  const predicted=predictedBlank(check.generatorV,fit.gain,fit.limitV,fit.darkUA,fit.crossoverV);
  if(Math.abs(predicted-check.outputMV)>.05)throw Error('Drive calibration review inconsistency');
  summary.driverCalibration={observed:{zero,low,middle,high},fit,check:{...check,predictedMV:predicted}};
  yield* photo('driver-check',`Light shielding recheck GEN ${check.generatorV.toFixed(3)} V, ${check.outputMV.toFixed(3)} mV`);yield front();
  const rows=[];for(const a of [0,30,67,90])rows.push(yield* pulse(0,a,'Load calibration with the shutter opened at zero field'));
  const load=fitPhotovoltaic(rows.slice(0,3),fit),test=photoFromReading(rows[3],fit,load);
  if(Math.abs(test.currentUA-(load.p+load.q))>.08)throw Error('Load calibration independent angle verification does not match.');
  summary.receiverCalibration={rows,fit:load,check:test};
  yield* photo('receiver-check',`After the gate was opened, 0.300 seconds later, the angle A was 90.0°, and the RMS voltage was ${rows[3].outputMV.toFixed(3)} mV.`);yield front();
  const endpoint0=yield* measure(0,'A0 Optical Low-End Pulse',fit,load);
  yield* photo('low',`After the gate was opened, 0.300 seconds later, GEN 0 V, A=0°, ${endpoint0.outputMV.toFixed(3)} mV RMS.`);yield front();
  const endpoint8=yield* measure(generatorForCellRMS(8,fit),'Limited CELL8 Optical High-End Point Pulse',fit,load);
  yield* photo('high',`After the gate was opened, 0.300 seconds later, GEN ${endpoint8.generatorV.toFixed(3)} V, A=0°, ${endpoint8.outputMV.toFixed(3)} mV RMS.`);yield front();
  summary.opticalEndpoints={endpoint0,endpoint8};
  if(endpoint8.currentUA-endpoint0.currentUA<1)throw Error('Finite optical endpoint not separated');
  let start=endpoint0;const answer={};
  for(const [field,fraction] of [['v10',.1],['v90',.9]]) {
   const target=endpoint0.currentUA+fraction*(endpoint8.currentUA-endpoint0.currentUA);
   note('scan-'+field,'Fix A at 0° and use the scan generator to record the actual RMS pulse reading after the switch is turned on.',false);
   let lower=start,upper;
   do {upper=yield* measure(Math.min(endpoint8.generatorV,lower.generatorV+.5),field+' coarse scan',fit,load);
    if(upper.currentUA>=target)break;lower=upper;
    if(lower.generatorV>=endpoint8.generatorV)throw Error('Threshold not enclosed');
   } while(true);
   while(upper.generatorV-lower.generatorV>.0011) {
    const mid=yield* measure((lower.generatorV+upper.generatorV)/2,field+' fine scan',fit,load);
    if(mid.currentUA<target)lower=mid;else upper=mid;
   }
   summary.brackets??={};summary.brackets[field]={lower,upper,targetCurrentUA:target};
   const checked=yield* measure(interpolate(lower,upper,target),field+' repeat check',fit,load);start=checked;
   answer[field]=roundV(calibratedCellRMS(checked.generatorV,fit));
   yield* photo(field,`After the gate was opened, 0.300 seconds later, GEN ${checked.generatorV.toFixed(3)} V, A=0°, ${checked.outputMV.toFixed(3)} mV RMS.`);yield front();
  }
  const r=read();yield* photo('result',`High threshold pulse review, after opening the gate for 0.300 seconds: GEN ${r.voltageV.toFixed(3)} V, A=${r.angleDeg.toFixed(1)}°, ${r.outputMV.toFixed(3)} mV RMS`);
  summary.estimate={...answer,units:'cell V rms',publicToleranceV:G.answerToleranceV};
  note('terminal',`The threshold voltage of the liquid crystal box is ${answer.v10.toFixed(3)} / ${answer.v90.toFixed(3)} V rms.`,true,5.5);
  yield {action:'answer',...answer};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
