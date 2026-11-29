import {referenceTools} from '../shared/bench-metrology.js';
import {KNOBS,sourceView,meterView,sampleView,memoryView,gaugeView} from './ballistic-geometry.js';
import {opticalAngle} from './ballistic-physics.js';

// Author-only policy: the sole measurement input is the rounded native display.
// Calibration uses physical reference contacts and finite voltage pulses.
export function createDCPolicy(s,renderer,view,readDisplay){
 const {camera,summary,note,turnTo,front,wait}=referenceTools(s,renderer,view);
 let gain,zero,theta0,linear,cubic,cal,cold,hot,hasAir=false,sourceSlope=1,sourceZero=0,airM=0;
 const combined={horizontal:0,vertical:80,zoom:1.5,target:[0,35,118]};
 note('dc-overview','Physical shunt, charge-feedback circuit and optical lever.',false);
 const native=()=>{
  const r=readDisplay();
  if(r.overload||r.offScale)throw Error('Native instrument is out of range');
  return r;
 };
 const read=()=>{
  const r=native(),resistance=cold.R+(hot.R-cold.R)*(r.temperatureC-cold.T)/(hot.T-cold.T);
  const currentA=(r.shuntV-zero)/(gain*resistance);
  const x=opticalAngle(r.spotMM,r.distanceMM,r.yawDeg)-theta0;
  const totalVs=linear*x+cubic*x*x*x;
  return {...r,currentA,totalVs,fluxVs:totalVs-airM*currentA};
 };
 function* set(id,value){
  const k=KNOBS[id];
  const quantum=(k.link??id)==='current'?.00001:id==='slew'?.001:id==='trim'?.01:.1;
  value=Math.round(value/quantum)*quantum;
  yield* turnTo(id,value,()=>{
   const r=native();
   return (k.link??id)==='current'?r.setCurrentA:id==='slew'?r.slewAps:
    id==='trim'?r.trimUV:id==='distance'?r.distanceMM:r.yawDeg;
  },k.rate);
 }
 function* photo(name,caption,pose=meterView()){
  yield front();
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* both(){
  yield camera.lookAt(combined.target,combined.horizontal,combined.vertical,combined.zoom);
 }
 function* selectInput(mode){
  for(let j=0;j<3&&native().input!==mode;j++)yield camera.hit('input','press');
  if(native().input!==mode)throw Error('Input contact is unavailable');
 }
 function* selectReference(mode){
  for(let j=0;j<5&&native().reference!==mode;j++)yield camera.hit('reference','press');
  if(native().reference!==mode)throw Error('Reference contact is unavailable');
  yield wait(.1);
 }
 function* compareResistors(name){
  yield* selectReference('RREF');const ref=native();
  const I=(ref.shuntV-zero)/(gain*cal.resistanceOhm);
  yield* selectReference('SHUNT');const shunt=native();
  remember(`${name}-reference`,ref);remember(`${name}-shunt`,shunt);
  return {R:(shunt.shuntV-zero)/(gain*I),T:shunt.temperatureC,I,set:ref.setCurrentA};
 }
 function remember(name,r){
  summary.readings.push({name,t_s:r.at,U_mV:r.shuntV*1000,Ts_C:r.temperatureC,
   X_mm:r.spotMM,L_mm:r.distanceMM,yaw_deg:r.yawDeg,input_uV:r.inputV*1e6});
 }
 function* moveTo(value,fine=false){
  yield* set(fine?'fine':'current',(value-sourceZero)/sourceSlope);
  return yield* settled();
 }
 function* settled(){
  let previous,stable=0;
  for(let j=0;j<80;j++){
   yield wait(2);const r=read();
   const currentResolution=Math.max(4e-5,Math.abs(r.currentA)*.0003);
   stable=previous&&Math.abs(r.currentA-previous.currentA)<currentResolution
    &&Math.abs(r.totalVs-previous.totalVs)<.00006&&Math.abs(r.inputV)<.5e-6?stable+1:0;
   if(stable>=2)return r;
   previous=r;
  }
  throw Error('Observed current and induction have not settled');
 }
 function crossing(a,b,center){
  return a.currentA+(b.currentA-a.currentA)*(center-a.fluxVs)/(b.fluxVs-a.fluxVs);
 }
 function* branch(sign,center,start,name){
  let previous=start;
  for(let j=1;j<=33;j++){
   const r=yield* moveTo(sign*j*.020,true);remember(`${name}-${j}`,r);
   if(sign*(r.fluxVs-center)>=0){
    summary.brackets??={};summary.brackets[name]=[previous,r].map(p=>({I_A:p.currentA,Q_Vs:p.fluxVs}));
    return {a:previous,b:r};
   }
   previous=r;
  }
  throw Error('No observed zero-flux bracket');
 }
 function* actions(){
  yield* photo('dc-sample','Unmarked core and its two winding counts.',sampleView());
  yield front();yield camera.lookAt(gaugeView().target,0,76,3.8);
  yield camera.hit('outside','turn',-20);
  yield camera.hit('inside','turn',20);
  yield camera.hit('height','turn',-20);
  const dimensions=native(),OD=dimensions.outsideMM/1000,ID=dimensions.insideMM/1000,Z=dimensions.heightMM/1000;
  const areaM2=(OD-ID)*Z/2,lengthM=Math.PI*(OD+ID)/2;
  summary.dimensions={OD_m:OD,ID_m:ID,Z_m:Z,area_m2:areaM2,length_m:lengthM};
  yield* photo('dc-gauges','Independent contact-gauge readings at the specimen surfaces.',gaugeView());
  yield front();
  if(s.output)yield camera.hit('output','press');
  if(s.hold)yield camera.hit('hold','press');
  yield* set('current',0);yield* set('slew',.25);
  yield* photo('dc-standards','Wired voltage, pulse and resistance standards.');
  cal=native().standards;
  yield front();yield* both();
  yield camera.hit('reference','press');yield wait(.1);const r0=native();remember('shunt-zero',r0);
  yield camera.hit('reference','press');yield wait(.1);const rp=native();remember('shunt-ref-positive',rp);
  yield camera.hit('reference','press');yield wait(.1);const rn=native();remember('shunt-ref-negative',rn);
  gain=(rp.shuntV-rn.shuntV)/(2*cal.referenceV);zero=(rp.shuntV+rn.shuntV)/2;
  if(Math.abs(zero-r0.shuntV)>2e-5)throw Error('Reference zero is inconsistent');
  yield* selectReference('SHUNT');
  yield* selectInput('SHORT');
  yield wait(.5);const bias=native();remember('input-short-before',bias);
  yield* set('trim',bias.trimUV+bias.inputV*1e6);
  yield wait(.5);remember('input-short-after',native());
  yield camera.hit('zero','press');yield wait(1);
  const o=native();theta0=opticalAngle(o.spotMM,o.distanceMM,o.yawDeg);remember('optical-zero',o);
  const angles=[];
  for(const [id,name]of [['plus','positive-one'],['plus','positive-two'],
   ['minus','return-one'],['minus','return-zero'],['minus','negative-one'],['minus','negative-two']]){
   yield camera.hit(id,'press');yield wait(1.5);
   const r=native();remember(`optical-${name}`,r);
   angles.push(opticalAngle(r.spotMM,r.distanceMM,r.yawDeg));
  }
  const q=cal.pulseV*cal.pulseS,x1=(angles[0]-angles[4])/2,x2=(angles[1]-angles[5])/2;
  cubic=(2*q/x2-q/x1)/(x2*x2-x1*x1);linear=q/x1-cubic*x1*x1;
  if(!(linear>0))throw Error('Optical calibration has reversed sign');
  summary.calibration={shuntGain:gain,shuntZeroV:zero,mirrorZeroRad:theta0,
   inverseLinearVsPerRad:linear,inverseCubicVsPerRad3:cubic};
  yield camera.hit('zero','press');yield wait(1);
  yield* photo('dc-optical-reference','The reference pulses traverse the actual integrator and moving-coil mirror.',memoryView());
  yield front();yield* both();
  if(native().polarity<0)yield camera.hit('polarity','press');
  yield camera.hit('output','press');yield* set('current',.1);
  for(let j=0;j<3;j++)yield wait(2);
  cold=yield* compareResistors('cold');
  yield* set('current',.8);
  for(let j=0;j<12;j++)yield wait(2);
  hot=yield* compareResistors('hot');
  if(hot.T-cold.T<5)throw Error('Thermal reference readings are too close');
  summary.calibration.resistanceComparisons={cold,hot};
  yield camera.hit('input','press');hasAir=native().input==='AIR';
  if(hasAir){
   yield* selectInput('AIR');
   yield* set('current',.8);
   const p=yield* settled();remember('air-positive-reference',p);
   yield* set('current',-.8);
   const n=yield* settled();remember('air-negative-reference',n);
   sourceSlope=(p.currentA-n.currentA)/(p.setCurrentA-n.setCurrentA);
   sourceZero=p.currentA-sourceSlope*p.setCurrentA;
   airM=(p.totalVs-n.totalVs)/(p.currentA-n.currentA);
   summary.calibration.sourceSlope=sourceSlope;summary.calibration.sourceZeroA=sourceZero;
   summary.calibration.airMutualH=airM;
   yield* photo('dc-air-reference','Auxiliary winding linkage at two observed primary currents.');
   yield front();yield* both();yield* selectInput('SHORT');
   yield* moveTo(0);
   yield camera.hit('zero','press');yield wait(1);
   yield camera.hit('minus','press');yield wait(1.5);
  }else{
   yield* selectInput('SHORT');yield* moveTo(0);
   yield camera.hit('zero','press');yield wait(1);
   yield camera.hit('minus','press');yield wait(1.5);
  }
  yield* selectInput('COIL');
  const plateau=yield* moveTo(.6);remember('positive-plateau',plateau);
  const positive=yield* moveTo(.7);remember('positive-saturation',positive);
  yield* photo('dc-positive-saturation','Raw screen coordinates at two high positive currents.');
  yield front();yield* both();
  const negative=yield* moveTo(-.7);remember('negative-saturation',negative);
  const center=(positive.fluxVs+negative.fluxVs)/2,k=cal.N2*areaM2;
  if(Math.abs((positive.fluxVs-plateau.fluxVs)/k)>.02)throw Error('No observed high-field plateau');
  const remMinus=yield* moveTo(0);remember('ascending-zero-current',remMinus);
  yield* photo('dc-remanence-negative','Negative-saturation return at observed zero current.');
  yield front();yield* both();
  const up=yield* branch(1,center,remMinus,'ascending');
  yield* photo('dc-coercivity-up','Last two manually configured ascending readings bracket the flux center.');
  yield front();yield* both();
  const positive2=yield* moveTo(.7);remember('positive-saturation-repeat',positive2);
  const remPlus=yield* moveTo(0);remember('descending-zero-current',remPlus);
  yield* photo('dc-remanence-positive','Positive-saturation return at observed zero current.');
  yield front();yield* both();
  const down=yield* branch(-1,center,remPlus,'descending');
  yield* photo('dc-coercivity-down','Last two manually configured descending readings bracket the flux center.');
  yield front();yield* both();
  const negative2=yield* moveTo(-.7);remember('negative-saturation-repeat',negative2);
  const finalCenter=(positive2.fluxVs+negative2.fluxVs)/2;
  const iUp=crossing(up.a,up.b,finalCenter),iDown=crossing(down.a,down.b,finalCenter);
  const Br=Math.abs(remPlus.fluxVs-remMinus.fluxVs)/(2*k);
  const Hc=(Math.abs(iUp)+Math.abs(iDown))/2*cal.N1/lengthM;
  summary.observations={center_Vs:finalCenter,zeroUp_A:iUp,zeroDown_A:iDown};
  summary.answer={Br:Number(Br.toFixed(4)),Hc:Number(Hc.toFixed(2))};
  yield* photo('dc-final-observations','Repeated saturation endpoints test the retained charge reference.',sourceView());
  note('dc-result',`Calibrated observations: Br ${Br.toFixed(4)} T; Hc ${Hc.toFixed(2)} A/m.`,true,6);
  yield {action:'answer',...summary.answer};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
