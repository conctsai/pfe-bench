import {common,keys,number} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp,quantize,integrate,displayed,markedEquilibrium,heatFlows,capture} from './physics.js';

export function createWorld(config){
 const seed=common(config,'refrigerator-cop');
 const instrument=config.instrument??{};
 keys(instrument,['variant','hardening'],'instrument');
 const hardening=instrument.hardening??false;if(typeof hardening!=='boolean')throw Error('Invalid hardening');
 const variant=instrument.variant??(seed%2?'bench':'module');
 if(!['bench','module'].includes(variant))throw Error('Invalid variant');
 const initial=config.initial??{};
 keys(initial,['driveA','heaterV','coolerOn','heaterOn','coldC','hotC'],'initial');
 let rng=seed>>>0;
 function random(){
  rng=(rng+0x6d2b79f5)>>>0;let x=rng;
  x=Math.imul(x^(x>>>15),x|1);x^=x+Math.imul(x^(x>>>7),x|61);
  return ((x^(x>>>14))>>>0)/4294967296;
 }
 // Specimen coefficients and the grading equilibrium stay closure-private.
 const p={
  device:{alpha:.046+.010*random(),resistance:1.15+.30*random(),conductance:.35+.14*random()},
  ambientC:quantize(23+3*random(),.1),
  hardening,leakExponent:hardening?1.25:1,
  leakWPerK:quantize((hardening?.48:.65)+.20*random(),.001),sinkWPerK:quantize(7.5+2*random(),.1),
  coldCapacity:variant==='bench'?300:200,hotCapacity:variant==='bench'?850:550,
  heaterOhm:8,markC:quantize(10+4*random(),.5),markA:quantize(2.8+.4*random(),.05)
 };
 if(hardening)Object.assign(p,{
  cartridgeCapacity:12,jacketCapacity:45,jacketBond:.35,jacketAmbient:.9,
  heaterBond:1.5+.4*random(),emissivity:.72,radiatingArea:.035,
  heaterTempco:.0032,heaterLeadOhm:.55+.15*random(),tecLeadOhm:.28+.14*random(),
  sensorTau:4,driveGain:1.018+.018*random(),driveZero:.018+.025*random(),
  rtdGain:1.01+.02*random(),rtdZero:.3+.5*random(),noisePhase:6.28*random(),
  meters:Array.from({length:4},(_,i)=>[i%2?.008+.008*random():.035+.045*random(),
   .95+.10*random(),i%2?.025+.018*random():.003+.003*random()]),
  meterCross:Array.from({length:4},(_,i)=>i%2?.018+.016*random():.04+.04*random()),
  legs:[.86,1.24].map((fraction,i)=>({alpha:p.device.alpha*fraction,
   resistance:p.device.resistance*(i?.53:.47),
   conductance:p.device.conductance*(i?2.5:1.7),
   resistanceTempco:.012+.009*random(),conductanceTempco:.006+.006*random()})),
  faceColdCapacity:6,faceHotCapacity:8,junctionCapacity:10,hotBond:14
 });
 const target=markedEquilibrium(p).cop;
 const setting=(key,limits,def)=>quantize(initial[key]===undefined?def:
  number(initial[key],limits.min,limits.max,'initial.'+key),limits.step);
 const flag=key=>{
  const v=initial[key]===undefined?false:initial[key];
  if(typeof v!=='boolean')throw Error('Invalid initial.'+key);
  return v;
 };
 const state={phase:'active',action_index:0,clicks:[],result:null,variant,hardening,t:0,
  driveA:setting('driveA',G.drive,0),heaterV:setting('heaterV',G.heater,0),
  coolerOn:flag('coolerOn'),heaterOn:flag('heaterOn'),
  coldC:initial.coldC===undefined?p.ambientC:number(initial.coldC,-10,60,'initial.coldC'),
  hotC:initial.hotC===undefined?p.ambientC:number(initial.hotC,5,70,'initial.hotC')};
 if(hardening){
  state.cartridgeC=state.coldC;state.jacketC=p.ambientC;
  state.faceColdC=state.coldC;state.faceHotC=state.hotC;state.junctionC=(state.coldC+state.hotC)/2;
  state.linkC=state.coldC;
  state.contactMm=0;
  state.sensors=[state.coldC,state.hotC,p.ambientC,state.cartridgeC,state.jacketC,
   state.linkC,state.faceColdC,state.junctionC,state.faceHotC];
  state.sensorChannel=0;state.meterMode=0;capture(state,p);
 }
 let destroyed=false;
 function alive(){if(destroyed)throw Error('World destroyed');}
 function active(){alive();if(state.phase!=='active')throw Error('Session ended');}
 function turn(id,turns){
  active();number(turns,-20,20,'turns');
  if(hardening&&['selector','meterMode'].includes(id)){
   const key=id==='selector'?'sensorChannel':'meterMode',max=id==='selector'?10:6;
   state[key]=Math.round(clamp(state[key]+turns*10,0,max));return true;
  }
  const spec=id==='drive'?G.drive:id==='heater'?G.heater:hardening&&id==='contact'?G.contact:null;
  if(!spec)return false;
  const key=id==='drive'?'driveA':id==='heater'?'heaterV':'contactMm';
  state[key]=quantize(clamp(state[key]+turns*spec.pitch,spec.min,spec.max),spec.step);
  return true;
 }
 function press(id){
  active();
  if(id==='coolerPower')state.coolerOn=!state.coolerOn;
  else if(id==='heaterPower')state.heaterOn=!state.heaterOn;
  else if(id==='sample'&&hardening)capture(state,p);
  else return false;
  return true;
 }
 function advance(seconds){
  active();number(seconds,0,120,'seconds');
  integrate(state,seconds,p);state.t+=seconds;
 }
 function read(){
  alive();
  const d=displayed(state,p);
  if(hardening)return d;
  return {...d,heaterOhm:p.heaterOhm};
 }
 function answer(action){
  active();keys(action,['action','cop'],'answer');
  if(action.action!=='answer')throw Error('Invalid answer action');
  const cop=number(action.cop,-Number.MAX_VALUE,Number.MAX_VALUE,'cop');
  const T=G.tolerances;
  const f=heatFlows(state,p);
  const cold=hardening?state.coldC:quantize(state.coldC,.01);
  const current=hardening?f.currentA:quantize(f.currentA,.001);
  const coldRate=hardening?60*f.coldRate:quantize(60*f.coldRate,.001);
  const hotRate=hardening?60*f.hotRate:quantize(60*f.hotRate,.001);
  const ready=state.coolerOn&&state.heaterOn&&Math.abs(cold-p.markC)<=T.temperatureC
   &&Math.abs(current-p.markA)<=T.currentA&&Math.abs(coldRate)<=T.driftKMin
   &&Math.abs(hotRate)<=T.driftKMin;
  const checks={cop:Math.abs(cop-target)<=Math.max(T.copAbsolute,T.copRelative*target),
   operatingPoint:ready};
  const correct=Object.values(checks).every(Boolean);
  state.result={correct,submitted:{cop},checks};state.phase=correct?'success':'failed';
  return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
