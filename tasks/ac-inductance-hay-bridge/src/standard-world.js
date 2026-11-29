import {common,keys,number} from '../shared/validate.js';
import {S} from './standard-geometry.js';
import {clamp,quantize,visibleMH,meterReading,createComparisonCircuit} from './standard-physics.js';

const MAX=Number.MAX_VALUE,MAX_TIME=1e6;
function randomGenerator(seed) {
 let s=seed>>>0;
 return ()=>{
  s=(s+0x6D2B79F5)>>>0;let z=s;
  z=Math.imul(z^(z>>>15),z|1);z^=z+Math.imul(z^(z>>>7),z|61);
  return ((z^(z>>>14))>>>0)/4294967296;
 };
}
export function createStandardWorld(config) {
 const seed=common(config,'ac-inductance');
 const instrument=keys(config.instrument,['design'],'instrument');
 if(instrument.design!=='standard-inductor')throw Error('Invalid standard-inductor design');
 const initial=keys(config.initial===undefined?{}:config.initial,
  ['rotorDeg','boxOhm','frequencyHz','power'],'initial');
 const random=randomGenerator(seed);
 // EXACT same specimen family and first two seeded draws as the released bench.
 // Never put the specimen values in state, readouts, calibration or the policy.
 const L=35+185*random(),R=90+230*random();
 const controls={
  rotor:{field:'rotorDeg',lo:S.rotorMin,hi:S.rotorMax,pitch:S.rotorPitch,step:S.rotorStep,initial:67},
  box:{field:'boxOhm',lo:S.boxMin,hi:S.boxMax,pitch:S.boxPitch,step:S.boxStep,initial:21},
  frequency:{field:'frequencyHz',lo:S.frequencyMin,hi:S.frequencyMax,pitch:S.frequencyPitch,step:S.frequencyStep,initial:600}
 };
 const state={phase:'active',action_index:0,clicks:[],result:null,design:'standard-inductor',t:0,
  power:initial.power===undefined?false:initial.power,winding:{},xMV:0,yMV:0,xOverload:false,yOverload:false};
 if(typeof state.power!=='boolean')throw Error('Invalid initial.power');
 const shaft={};
 function publishSettings() {
  for(const [id,c] of Object.entries(controls)) {
   state[c.field]=quantize(shaft[id],c.lo,c.hi,c.step);
   state.winding[id]=(shaft[id]-c.lo)/c.pitch;
  }
  state.standardLmH=visibleMH(shaft.rotor);
 }
 for(const [id,c] of Object.entries(controls))shaft[id]=number(
  initial[c.field]===undefined?c.initial:initial[c.field],c.lo,c.hi,'initial.'+c.field);
 publishSettings();
 // The variometer and rheostat are continuous. Their calibrated readouts are
 // rounded, not secret high-precision answers. The DDS is an integer-Hz encoder.
 const settings=()=>({rotorDeg:shaft.rotor,boxOhm:shaft.box,frequencyHz:state.frequencyHz,power:state.power});
 const circuit=createComparisonCircuit(L,R,settings());
 let destroyed=false;
 const alive=()=>{if(destroyed)throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active')throw Error('Session ended');};
 function publishDetector() {
  const f=circuit.at(state.t).filter,x=f.re*1000,y=f.im*1000;
  state.xMV=meterReading(x);state.yMV=meterReading(y);
  state.xOverload=Math.abs(x)>S.meterLimitMV;state.yOverload=Math.abs(y)>S.meterLimitMV;
 }
 function turn(id,turns) {
  active();if(!Object.hasOwn(controls,id))return;
  number(turns,-MAX,MAX,'turns');
  const c=controls[id],before=shaft[id];
  const accepted=clamp(turns,(c.lo-before)/c.pitch,(c.hi-before)/c.pitch);
  shaft[id]=clamp(before+accepted*c.pitch,c.lo,c.hi);
  publishSettings();
  if(shaft[id]!==before)circuit.configure(state.t,settings());
 }
 function press(id) {
  active();if(id==='power') {state.power=!state.power;circuit.configure(state.t,settings());}
 }
 function advance(seconds) {
  active();number(seconds,0,MAX_TIME-state.t,'seconds');
  if(!seconds)return;
  state.t+=seconds;publishDetector();
 }
 function read() {
  alive();
  return {power:state.power,frequencyHz:state.frequencyHz,rotorDeg:state.rotorDeg,
   standardLmH:state.standardLmH,boxOhm:state.boxOhm,xMV:state.xMV,yMV:state.yMV,
   xOverload:state.xOverload,yOverload:state.yOverload,
   calibration:{pOhm:S.pOhm,qOhm:S.qOhm,standardLossOhm:S.standardLossOhm,
    sourceRmsV:S.sourceRmsV,detectorOhm:S.detectorOhm,detectorTauS:S.detectorTauS}};
 }
 function answer(action) {
  active();keys(action,['action','L','R'],'answer');
  if(action.action!==undefined&&action.action!=='answer')throw Error('Invalid answer action');
  const l=number(action.L,-MAX,MAX,'L (mH)'),r=number(action.R,-MAX,MAX,'R (ohms)');
  // Released score, units and tolerances; no balance/procedure/clock gate.
  const correct=Math.abs(l-L)<=Math.max(2,.03*L)&&Math.abs(r-R)<=Math.max(4,.03*R);
  state.result={correct,submitted:{L:l,R:r}};state.phase=correct?'success':'failed';
  return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
