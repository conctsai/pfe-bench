// Author policy: geometry only for visible targeting; the reduction uses the
// signed, quantized voltage / angle display and the engraved wavelength chart.
import {referenceTools} from '../shared/bench-metrology.js';
import {G,LINES,lineAngle,meterView,chartView,opticsView} from './self-charging-geometry.js';
import {C,E_CHARGE} from './self-charging-physics.js';
import {fitLine} from './physics.js';

export function createSelfChargingPolicy(s,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(s,renderer,view);
 let clock=0;
 note('overview','Mercury Light Grid and Self-Charging Photoelectric Head: Measuring Open-Circuit Equilibrium Voltage at Different Frequencies, and Determining h and Work Function.',false);
 const read=()=>{const r=readDisplay();if(r.overload||!Number.isFinite(r.volts))throw Error('Electrometer overload');return {...r,t:clock};};
 function* delay(seconds){yield wait(seconds);clock+=seconds;return read();}
 function* photo(name,caption,pose=meterView()){
  yield front();note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* darkReset(){
  if(!read().shutter)yield camera.hit('source:shutter','press');
  if(!read().reset)yield camera.hit('head:reset','press');
  yield* delay(2);
 }
 function* illuminate(){
  if(read().reset)yield camera.hit('head:reset','press');
  if(read().shutter)yield camera.hit('source:shutter','press');
 }
 function* settle(samples){
  let previous=read(),stable=0;const start=clock;
  for(let i=0;i<50;i++){
   const p=yield* delay(2);samples.push({t:p.t,volts:p.volts,angle:p.angle});
   stable=Math.abs(p.volts-previous.volts)<=.00021?stable+1:0;
   previous=p;
   if(clock-start>=16&&stable>=3)return p;
  }
  throw Error('No observed voltage plateau within 100 s');
 }
 function* actions(){
  yield* photo('wavelengths','Read the wavelength of the spectral line, calibration angle, and grating density from the nameplate; ensure that the positive input of the voltmeter is connected to A and the negative input to K.',chartView());
  yield* photo('optical-layout','The photoelectric head selects a first-order spectral line along an arc, and the aperture, beam, and rotating arm share the same geometry.',opticsView());
  yield* photo('zero','Block the light and close the RESET button. Allow the capacitor to discharge through the reset resistor, and record the voltage at the zero point of the voltmeter.');
  if(!read().power)yield camera.hit('source:power','press');
  yield* darkReset();
  const zero=read().volts;summary.zeroV=zero;
  note('zero-reading','Zero reading after resetting in the dark = '+zero.toFixed(4)+' V.',false);
  yield* turnTo('source:slit',4,()=>read().slitWidth,G.slitPitch);
  const points=[];
  for(let i=0;i<LINES.length;i++){
   const nm=LINES[i],slug=String(nm).replace('.','-');
   if(i)yield* darkReset();
   const target=Math.round(lineAngle(nm)*1000)/1000;
   yield* turnTo('arm:coarse',target,()=>read().angleSet,G.coarsePitch);
   for(let j=0;read().moving;j++){if(j>12)throw Error('Goniometer did not settle');yield* delay(1);}
   yield* illuminate();
   note('charging-'+slug,nm+' nm. Release reset and admit light. Charge accumulates on the capacitor with no applied bias.');
   const early=yield* delay(.25),samples=[{t:early.t,volts:early.volts,angle:early.angle}];
   const plateau=yield* settle(samples),U=zero-plateau.volts;
   const record={kind:'equilibrium',wavelengthNm:nm,angle:plateau.angle,zeroV:zero,volts:plateau.volts,retardingV:U,samples};
   summary.readings.push(record);
   if(U>.04)points.push({x:C/(nm*1e-9)/1e14,y:U});
   yield* photo('equilibrium-'+slug,nm+' nm. Equilibrium reading = '+plateau.volts.toFixed(4)+' V. Convert the instrument reading according to the operating instructions to obtain U ≈ '+U.toFixed(4)+' V.');
   if(i===0){
    yield* darkReset();
    yield* turnTo('source:slit',.8,()=>read().slitWidth,G.slitPitch);
    yield* illuminate();
    note('dim-charge','When the slit is reduced to 0.80 mm, the same spectral line is observed after re-discharge and charging; the voltage rise is slower in the early stage.');
    const dimEarly=yield* delay(.25),dimSamples=[{t:dimEarly.t,volts:dimEarly.volts,angle:dimEarly.angle}];
    const dim=yield* settle(dimSamples);
    summary.readings.push({kind:'intensity-check',wavelengthNm:nm,slitWidth:.8,zeroV:zero,volts:dim.volts,retardingV:zero-dim.volts,samples:dimSamples});
    yield* photo('dim-equilibrium','Reducing light intensity changes the charging time; the final value remains approximately constant under low load conditions, but weak light still has a minor leakage effect.');
    yield camera.hit('source:shutter','press');yield* delay(2);
    note('retained-charge','Closing the optical path does not equal resetting: High input impedance causes the capacitor to retain voltage in the dark.');
    const retained=yield* delay(2);summary.retained={volts:retained.volts,t:retained.t};
    yield camera.hit('head:reset','press');
    note('discharge','Closing the reset resistor allows the voltage to decay over time.');
    yield* delay(.2);yield* delay(1.8);
    yield* turnTo('source:slit',4,()=>read().slitWidth,G.slitPitch);
   }
  }
  if(points.length<3)throw Error('Insufficient emitting spectral lines');
  const fit=fitLine(points),h=fit.slope*E_CHARGE/1e14,phi=-fit.intercept;
  summary.fit={frequencyUnitHz:1e14,slope:fit.slope,intercept:fit.intercept,h,phi,
   rmsV:Math.sqrt(points.reduce((v,p)=>v+(p.y-fit.slope*p.x-fit.intercept)**2,0)/points.length)};
  note('result','The slope and intercept of U versus frequency give h ≈ '+h.toExponential(4)+' J·s, φ ≈ '+phi.toFixed(4)+' eV.',true,6);
  yield {action:'answer',h:Number(h.toPrecision(8)),phi:Number(phi.toFixed(6))};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
