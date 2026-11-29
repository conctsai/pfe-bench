import {referenceTools} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {meterView,sourceView,thermalView,markView,calibrationView,rtdCalibrationView,ratioCalibrationView,bathView,routingView} from './render.js';

export function createPolicy(state,renderer,view,readings) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const visible=id=>{
  const r=readings[id]();
  if(!r)throw Error('The current screen does not display a readable meter:'+id);
  return r;
 };
 const source=()=>visible('source'),thermal=()=>visible('thermal'),meter=()=>visible('meter');
 let ntcCal=null,tempCal=null,ratioCal=null,railMeanMV=null,railOffsetMV=null;
 const lerp=(x,x0,x1,y0,y1)=>y0+(x-x0)*(y1-y0)/(x1-x0);
 function elementTemperature(indicated) {
  if(!tempCal)throw Error('The temperature calibration plate has not been read yet.');
  return indicated<=tempCal.ind40C?
   lerp(indicated,tempCal.ind35C,tempCal.ind40C,35,40):
   lerp(indicated,tempCal.ind40C,tempCal.ind45C,40,45);
 }
 function bypassResistance(elementC) {
  return elementC<=40?lerp(elementC,35,40,ntcCal.r35Ohm,ntcCal.r40Ohm):
   lerp(elementC,40,45,ntcCal.r40Ohm,ntcCal.r45Ohm);
 }
 const setI=value=>turnTo('current',Number((Math.round(value/G.current.quantum)*G.current.quantum).toFixed(3)),
  ()=>source().setMA,G.current.pitch);
 const setT=value=>turnTo('temperature',value,()=>thermal().setC,G.temperature.pitch);
 const aim=pose=>camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 function* focus(pose) {
  // The target may already project inside the current public image. Only
  // reset when the standard camera helper cannot form a legal focus action.
  let action;
  try {action=aim(pose);} catch {yield front();action=aim(pose);}
  yield action;
 }
 // Caption the already rendered frame; do not add a camera/measurement macro.
 const capture=(name,caption)=>note(name,caption,false);
 function sourceCurrent(off=false) {
  const r=source();
  if(off) {
   if(r.regulation!=='OFF'||r.currentMA!==0)throw Error('The zero current state of the source has not been established.');
  } else if(r.regulation!=='CC'||Math.abs(r.currentMA-r.setMA)>.00051)
   throw Error('The actual total current of the source has not stabilized yet.');
  return r.currentMA;
 }
 // Read only the last rendered reference digits and lit residual division.
 // Exact zero is NOT required: the residual is a calibrated signed reading.
 const ranges=[200,20,2,.2];
 function* adjust(id,desired,old,pitch) {
  const turns=(desired-old)/pitch;if(Math.abs(turns)<1e-9)return;
  let action;
  try {action=camera.hit(id,'turn',turns);} catch {
   yield front();action=camera.hit(id,'turn',turns);
   yield action;yield aim(meterView(state));return;
  }
  yield action;
 }
 function trackAt(dial) {
  // Only the eleven resistance values printed in the last rendered certificate.
  const table=ratioCal.trackRMinusOhm;
  if(!Array.isArray(table)||table.length!==11)throw Error('The orbital calibration table is not fully read.');
  const position=Math.max(0,Math.min(10,(dial+1000)/200)),n=Math.min(9,Math.floor(position));
  const R=lerp(position,n,n+1,table[n],table[n+1]);
  return {x:2*R/ratioCal.trackOhm-1,gradient:(table[n+1]-table[n])/(.1*ratioCal.trackOhm)};
 }
 const terms=r=>{
  const {x}=trackAt(r.dialPermille),a=ratioCal.trackOhm/(4*ratioCal.loadOhm),d=1+a*(1-x*x);
  return {A:x/d+r.residualDivision*r.fullScalePermille/20000,C:1/d};
 };
 function* nativeVoltage() {
  for(let n=0;n<40;n++) {
   const r=meter(),index=ranges.indexOf(r.fullScalePermille);
   if(index<0)throw Error('Unread Proportion Residual Range');
   if(!r.overload&&index===3)return r;
   if(r.overload&&index>0) {
    yield* adjust('sensitivity',0,index,G.sensitivity.pitch);continue;
   }
   if(r.overload) {
    const desired=Math.max(G.reference.min,Math.min(G.reference.max,r.dialPermille+r.overload*r.fullScalePermille));
    if(desired===r.dialPermille)throw Error('Insufficient voltage division in the voltage divider');
    yield* adjust('reference',desired,r.dialPermille,G.reference.pitch);continue;
   }
   // Feedback-only centering. An approximate positive derivative suffices;
   // the result is always read from the actual residual, never the setpoint.
   const {x,gradient}=trackAt(r.dialPermille),a=ratioCal.trackOhm/(4*ratioCal.loadOhm),d=1+a*(1-x*x);
   const q=railMeanMV===null?0:railOffsetMV/railMeanMV;
   const derivative=gradient*(d+2*a*x*(q+x))/(d*d);
   const estimate=r.dialPermille+r.residualDivision*r.fullScalePermille/20/derivative;
   const desired=Math.max(G.reference.min,Math.min(G.reference.max,Math.round(estimate*10)/10));
   yield* adjust('reference',desired,r.dialPermille,G.reference.pitch);
   yield* adjust('sensitivity',index+1,index,G.sensitivity.pitch);
  }
  throw Error('Uncreated readable proportion residual intervals');
 }
 function* selectInput(mode) {
  const old=['D1','SHORT','STD'].indexOf(meter().inputLabel);
  if(old<0)throw Error('Invisible Input Selection');
  yield* adjust('input',mode,old,G.input.pitch);
  yield wait(10); // the original 0.6 s voltage response, not an auto-calibration
 }
 function* calibrateVoltage() {
  if(state.variant==='module') {
   // The rear table strip is behind the tall housing in FRONT. A normal
   // public overhead look exposes it before selecting its printed surface.
   yield front();
   yield {action:'look',vertical:85-view().vertical,horizontal:-view().horizontal};
  }
  yield* focus(ratioCalibrationView(state));ratioCal=visible('ratioCalibration');
  summary.ratioCertificate={...ratioCal};
  capture('ratio-circuit','Axial position of segmented homogeneous orbits / R− calibration table, voltage divider circuit, resistance values and independent 500.000 mV standard.');
  yield* focus(meterView(state));
  yield* selectInput(1);const zero=yield* nativeVoltage();
  capture('ratio-short',`INPUT SHORT; DIAL ${zero.dialPermille.toFixed(1)} ‰; ${zero.residualDivision} DIV; FS ±${zero.fullScalePermille} ‰.`);
  yield* selectInput(2);const standard=yield* nativeVoltage();
  capture('ratio-standard',`INPUT STD; DIAL ${standard.dialPermille.toFixed(1)} ‰; ${standard.residualDivision} DIV; FS ±${standard.fullScalePermille} ‰.`);
  const z=terms(zero),v=terms(standard);
  railMeanMV=ratioCal.standardMV/(v.A-v.C*z.A/z.C);
  railOffsetMV=-railMeanMV*z.A/z.C;
  summary.voltageCalibration={zero:{...zero},standard:{...standard},railMeanMV,railOffsetMV};
  if(!(railMeanMV>0))throw Error('Voltage calibration matrix is irreversible.');
  yield* selectInput(0);
 }
 function* voltage() {
  if(railMeanMV===null)throw Error('Unobserved independent standards');
  const r=yield* nativeVoltage(),t=terms(r);
  return {...r,voltageMV:railMeanMV*t.A+railOffsetMV*t.C};
 }
 function* row(label,currentMA) {
  const r=yield* voltage();
  return {label,temperatureC:r.probeC,voltageMV:r.voltageMV,currentMA,
   native:{dialPermille:r.dialPermille,fullScalePermille:r.fullScalePermille,
    residualDivision:r.residualDivision,overload:r.overload,inputLabel:r.inputLabel}};
 }
 const caption=r=>`INPUT: ${r.native.inputLabel}; DIAL: ${r.native.dialPermille.toFixed(1)} ‰; RESIDUAL: ${r.native.residualDivision} DIV, FS ±${r.native.fullScalePermille} ‰; Pt100 IND: ${r.temperatureC.toFixed(2)} °C.`;
 function save(name,r) {summary.readings.push(r);capture(name,caption(r));return r;}
 function* settle() {
  // Temperature remains readable during voltage overload. Do not waste
  // fine-balance actions chasing a plainly moving thermal transient.
  let previous=meter().probeC;
  for(let n=0;n<12;n++) {
   yield wait(120);const temperature=meter().probeC;
   if(Math.abs(temperature-previous)<.011) {
    const before=yield* voltage();yield wait(30);const after=yield* voltage();
    if(Math.abs(after.probeC-before.probeC)<.011&&Math.abs(after.voltageMV-before.voltageMV)<.021)return;
   }
   previous=temperature;
  }
  throw Error('During the public waiting period, the meter reading has not yet stabilized.');
 }
 function* onPoint(name,zero) {
  const Rprinted=bypassResistance(elementTemperature(zero.temperatureC));
  yield* focus(sourceView(state));
  // 0.600 V is the printed calibration excitation, not a hidden diode value.
  yield* setI(G.markedMA+600/Rprinted);
  if(source().regulation==='OFF')yield camera.hit('power','press');
  for(let n=0;n<4;n++) {
   yield wait(30);
   const forceMA=sourceCurrent();
   capture('source-'+name,`I SUM = ${forceMA.toFixed(3)} mA; CC.`);
   yield* focus(meterView(state));
   const measured=yield* row(name+' ON',forceMA);
   if(Math.abs(measured.temperatureC-zero.temperatureC)>.015)throw Error('ON/OFF temperature mismatch');
   const dropMV=measured.voltageMV-zero.voltageMV;
   const inferredDiodeMA=forceMA-dropMV/Rprinted; // mV/ohm = mA
   if(Math.abs(inferredDiodeMA-G.markedMA)<=.001) {
    save(name,measured);return measured;
   }
   const desiredForce=G.markedMA+dropMV/Rprinted;
   if(desiredForce<G.current.min||desiredForce>G.current.max)throw Error('The required total current exceeds the instrument\'s range.');
   yield* focus(sourceView(state));yield* setI(desiredForce);
  }
  throw Error('The D1 operating current was not established within the meter’s resolution.');
 }
 function* actions() {
  note('overview','PN junction, externally connected NTC, copper FORCE circuit, and high-resistance SENSE/Pt100 meter.',false);
  yield aim(markView(state));
  capture('mark','Nameplate operating point: I* (D1) = 1.000 mA; Pt100 component T* = 40.00 °C.');
  yield* focus(calibrationView(state));
  ntcCal=visible('calibration');summary.calibration={...ntcCal};
  capture('calibration',`NTC Calibration: 35 °C ${ntcCal.r35Ohm} Ω; 40 °C ${ntcCal.r40Ohm} Ω; 45 °C ${ntcCal.r45Ohm} Ω.`);
  yield* focus(rtdCalibrationView(state));
  tempCal=visible('rtdCalibration');summary.rtdCalibration={...tempCal};
  capture('rtd-calibration',`The temperature applied is 35/40/45 °C; the secondary line indicates ${tempCal.ind35C.toFixed(2)}/${tempCal.ind40C.toFixed(2)}/${tempCal.ind45C.toFixed(2)} °C.`);
  const lowSet=Number((Math.ceil(tempCal.ind35C/G.temperature.quantum)*G.temperature.quantum).toFixed(1));
  const highSet=Number((Math.floor(tempCal.ind45C/G.temperature.quantum)*G.temperature.quantum).toFixed(1));

  yield* calibrateVoltage();

  // Public camera-only inspection evidence; no new measurement requirement.
  yield* focus(routingView(state));
  capture('routing-rear','Backside of the bathtub: The two temperature leads enter the liquid surface along the rear of the crossbeam.');
  yield* focus(bathView(state));
  capture('routing-front','Front of the bathtub: D1, Pt100, NTC, and immersion coil.');
  yield* focus(sourceView(state));
  capture('initial-source','Source tables: I SUM, SET, and current output status.');
  if(source().regulation!=='OFF')yield camera.hit('power','press');
  yield wait(5);const lowZeroCurrent=sourceCurrent(true);
  capture('source-off-low',`I SUM = ${lowZeroCurrent.toFixed(3)} mA; OFF.`);
  yield* focus(thermalView(state));yield* setT(lowSet);
  capture('thermal',`Thermostat: SET IND ${lowSet.toFixed(1)} °C; BATH IND is a two-wire reading.`);
  yield* focus(meterView(state));yield* settle();
  const loZero=save('zero-low',yield* row('LOW TEMPERATURE OFF',lowZeroCurrent));
  const lo=yield* onPoint('lower',loZero);

  yield* focus(sourceView(state));yield camera.hit('power','press');
  yield wait(5);const highZeroCurrent=sourceCurrent(true);
  capture('source-off-high',`I SUM = ${highZeroCurrent.toFixed(3)} mA; OFF.`);
  yield* focus(thermalView(state));yield* setT(highSet);
  capture('high-set',`Thermostat: SET IND ${highSet.toFixed(1)} °C; BATH IND is a two-wire reading.`);
  yield* focus(meterView(state));yield* settle();
  const hiZero=save('zero-high',yield* row('High temperature OFF',highZeroCurrent));
  const hi=yield* onPoint('upper',hiZero);
  const lowElementC=elementTemperature(lo.temperatureC),highElementC=elementTemperature(hi.temperatureC);
  if(!(lowElementC<G.markedC&&highElementC>G.markedC))throw Error('The reference temperature range does not include the temperature of the marked components.');
  // Only the displayed resistance certificate, raw voltage, source current and
  // Pt100 readings were used. No exact NTC function, branch state or target read.
  const lowDrop=lo.voltageMV-loZero.voltageMV,highDrop=hi.voltageMV-hiZero.voltageMV;
  const coefficient=(highDrop-lowDrop)/(highElementC-lowElementC);
  yield* focus(markView(state));capture('calculation','Working point and wire material label.');
  note('result','Measurement record completed; the unit of submission is mV/K.',true,5.5);
  yield {action:'answer',coefficient:Number(coefficient.toFixed(3))};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
