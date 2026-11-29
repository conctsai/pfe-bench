import {referenceTools} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {PT100} from './metrology.js';
import {fitJunction,linearArmOhm} from './junction-reduction.js';
import {meterView,shuntView,circuitView,bridgePlateView,rtdCertificateView,terminationView,bathView,wellView,wellSideView,wellSupportView,wellHeadView} from './render.js';
import {meterReadings} from './readings.js';

export function temperatureFromRTD(ohm) {
 const d=ohm/PT100.r0Ohm-1;
 return 2*d/(PT100.A+Math.sqrt(PT100.A**2+4*PT100.B*d));
}
// Historical linear-network inverse, retained for explicit v2 regression controls.
export function armFromMV(mV) {
 const v=mV/1000,g=G.r0Ohm/G.detectorLoadOhm;
 return G.r0Ohm*(G.sourceV+(2+g)*v)/(G.sourceV-(2+3*g)*v)/1000;
}
export function fitCharacteristic(readings) {
 if(readings.length===2) {
  const [a,b]=readings,ka=a.temperature+273.15,kb=b.temperature+273.15;
  const beta=Math.log(a.resistance/b.resistance)/(1/ka-1/kb);
  return {beta,R25:a.resistance/Math.exp(beta*(1/ka-1/G.referenceK))};
 }
 const xs=readings.map(r=>1/(r.temperature+273.15)-1/G.referenceK);
 const ys=readings.map(r=>Math.log(r.resistance));
 const xm=xs.reduce((a,b)=>a+b,0)/xs.length,ym=ys.reduce((a,b)=>a+b,0)/ys.length;
 let xx=0,xy=0;
 for(let i=0;i<xs.length;i++){xx+=(xs[i]-xm)**2;xy+=(xs[i]-xm)*(ys[i]-ym);}
 const beta=xy/xx;return {beta,R25:Math.exp(ym-beta*xm)};
}
export function createPolicy(state,renderer,view) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 function readSelected() {
  const m=meterReadings(state),rtdOhm=m.temperature.value;
  return {rtdOhm,temperature:temperatureFromRTD(rtdOhm),mV:m.mV.value};
 }
 function lookAt(viewFunction) {
  const p=viewFunction(state);return camera.lookAt(p.target,p.horizontal,p.vertical,p.zoom);
 }
 function* photo(name,caption,viewFunction=meterView) {
  note(name,caption);yield lookAt(viewFunction);
 }
 function* bridgeInput() {
  yield lookAt(meterView);
  if(state.meterInput!=='bridge')yield camera.hit('select','press');
 }
 function* pair(name,alreadyAtBridge=false) {
  if(!alreadyAtBridge)yield* bridgeInput();
  const a=readSelected();
  // These captions bind to the already returned real measuring frame.
  note(name+'-bridge','BRIDGE '+a.mV.toFixed(1)+' mV; Pt100 '+a.rtdOhm.toFixed(2)+' Ω',false);
  yield camera.hit('select','press');
  const b=readSelected();
  if(a.rtdOhm!==b.rtdOhm)throw Error('Probe changed during time-frozen input commutation');
  note(name+'-D1','D1 '+b.mV.toFixed(1)+' mV; Pt100 '+b.rtdOhm.toFixed(2)+' Ω',false);
  yield camera.hit('select','press');
  return {...a,bridgeMV:a.mV,diodeMV:b.mV};
 }
 function* settled() {
  yield* bridgeInput();
  let before=readSelected(),same=0;
  for(let i=0;i<12;i++) {
   yield wait(30);const now=readSelected();
   same=now.rtdOhm===before.rtdOhm && now.mV===before.mV?same+1:0;
   if(same===2)return;
   before=now;
  }
  throw Error('Native bridge/Pt100 readings did not stabilize within 360 s');
 }
 function* actions() {
  note('overview','Silicon junction probe, detector with switchable input load, and Pt100',false);
  yield* photo('bridge-plate','Bridge: 1.200 V DC, three standard arms of 10.000 kΩ each',bridgePlateView);
  yield front();yield* photo('input-box','Detector input selection connected in parallel with a 10.000 kΩ input load',terminationView);
  yield front();yield* photo('rtd-certificate','Pt100 Four-Wire Calibration Certificate',rtdCertificateView);
  if(state.variant!=='analog') {
   yield front();yield* photo('circuit','Probe Circuit: D1, NTC LINK, parallel regulator, and SHUNT',circuitView);
  }
  yield front();yield lookAt(shuntView);
  // A real screw travel to the mechanical seat, not an alignment macro.
  yield camera.hit('depth','turn',20);
  if(state.ptHigh)yield camera.hit('pt-current','press');
  if(state.variant!=='analog') {
   yield front();yield* photo('head-depth-current','Pt100 insert depth and current readings',wellHeadView);
   yield front();yield* photo('support-clearance','Casing Guide Ring and External Support Arm',wellSupportView);
   yield front();yield lookAt(bathView);
   yield* photo('closed-tip-front','Sealed glass ends, copper bases, fixed NTC and Pt100 sensors.',wellView);
   yield front();yield lookAt(bathView);
   yield* photo('closed-tip-side','Side view of the same probe mount with the insert at the same depth',wellSideView);
   yield front();yield lookAt(shuntView);
  }
  if(!state.ntcConnected)yield camera.hit('link','press');
  if(!state.shortClosed)yield camera.hit('short','press');
  note('short-contact','SHUNT SHORT, NTC LINK IN',false);
  yield front();const short=yield* pair('short');
  yield front();if(state.variant!=='analog')yield lookAt(shuntView);
  yield camera.hit('short','press');yield camera.hit('link','press');
  note('isolated-contact','SHUNT OPEN, NTC LINK OUT',false);
  yield front();const isolated=yield* pair('isolated');
  yield front();if(state.variant!=='analog')yield lookAt(shuntView);yield camera.hit('link','press');
  note('normal-contact','SHUNT OPEN, NTC LINK IN',false);
  yield front();if(state.heater)yield camera.hit('heater','press');
  yield* settled();const cold=yield* pair('cold',true);
  const normals=[cold];
  // The retained analog meter has 20x coarser voltage steps. A temperature sweep
  // supplies genuinely new indications, not repeated averaging of one rounded value.
  const warmTargets=state.variant==='analog'?[30,42,56,72]:[67];
  for(const warmTarget of warmTargets) {
   yield front();yield* turnTo('set',warmTarget,()=>Number(state.targetC.toFixed(1)),G.setPitch);
   note('heat-'+warmTarget,'Thermostat setpoint = '+warmTarget.toFixed(1)+' °C');
   if(!state.heater)yield camera.hit('heater','press');
   yield* settled();normals.push(yield* pair('warm-'+warmTarget,true));
  }
  const hot=normals.at(-1);
  // Every pair is acquired through actual selected native inputs.
  const fit=fitJunction([short,isolated,...normals]);
  const resolution=state.variant==='analog'?.002:.0001;
  if(fit.maxVoltageResidual>5*resolution)throw Error('Junction fit inconsistent with native readings');
  const leadKOhm=linearArmOhm(short,fit)/1000;
  const parallelKOhm=linearArmOhm(isolated,fit)/1000-leadKOhm;
  function recover(r) {
   const armKOhm=linearArmOhm(r,fit)/1000,y=armKOhm-leadKOhm;
   if(!(y>0 && y<parallelKOhm))throw Error('Nonphysical calibrated NTC branch');
   return {...r,armKOhm,resistance:1/(1/y-1/parallelKOhm)};
  }
  const characteristic=normals.map(recover),{beta,R25}=fitCharacteristic(characteristic);
  summary.calibration={short,isolated,fit,leadKOhm,parallelKOhm};
  summary.characteristic=characteristic;summary.readings.push(characteristic[0],characteristic.at(-1));
  note('hot','BRIDGE '+hot.bridgeMV.toFixed(1)+' mV; Pt100 '+hot.rtdOhm.toFixed(2)+' Ω',false);
  note('result','Record the instrument readings and switched-input calibration, then submit the parameters.',true,4);
  yield {action:'answer',beta,R25};
 }
 const it=actions();return {next:()=>it.next().value??null};
}
