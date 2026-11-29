import {common,keys,number} from '../shared/validate.js';
import {P} from './phasor-geometry.js';
import {clamp,quantize,createCircuit} from './phasor-physics.js';
import {acquire} from './phasor-scope.js';

const MAX=Number.MAX_VALUE, MAX_TIME=1e6;
function randomGenerator(seed) {
 let s=seed>>>0;
 return ()=>{
  s=(s+0x6D2B79F5)>>>0;let z=s;
  z=Math.imul(z^(z>>>15),z|1);z^=z+Math.imul(z^(z>>>7),z|61);
  return ((z^(z>>>14))>>>0)/4294967296;
 };
}

export function createPhasorWorld(config) {
 const seed=common(config,'ac-inductance');
 const instrument=keys(config.instrument,['design'],'instrument');
 if(instrument.design!=='phasor-impedance')throw Error('Invalid phasor design');
 const initial=keys(config.initial===undefined?{}:config.initial,
  ['frequencyHz','amplitudeV','output','running','timebaseIndex','ch1Index','ch2Index'],'initial');
 const random=randomGenerator(seed);
 // Passive audio coil, with modest winding loss. These two specimen properties
 // remain closure-private; neither the scope nor the reference gets them.
 const L=85+95*random(), R=18+18*random();
 const controls={
  frequency:{field:'frequencyHz',lo:P.frequencyMin,hi:P.frequencyMax,pitch:P.frequencyPitch,step:P.frequencyStep,initial:250},
  amplitude:{field:'amplitudeV',lo:P.amplitudeMin,hi:P.amplitudeMax,pitch:P.amplitudePitch,step:P.amplitudeStep,initial:1.200},
  timebase:{field:'timebaseIndex',lo:0,hi:P.timeDivUS.length-1,pitch:P.switchPitch,step:1,initial:4},
  ch1:{field:'ch1Index',lo:0,hi:P.voltDiv.length-1,pitch:P.switchPitch,step:1,initial:5},
  ch2:{field:'ch2Index',lo:0,hi:P.voltDiv.length-1,pitch:P.switchPitch,step:1,initial:4}
 };
 const state={phase:'active',action_index:0,clicks:[],result:null,design:'phasor-impedance',
  t:0,output:initial.output===undefined?false:initial.output,
  running:initial.running===undefined?true:initial.running,winding:{}};
 if(typeof state.output!=='boolean'||typeof state.running!=='boolean')throw Error('Invalid initial switch');
 const shaft={};
 for(const [id,c] of Object.entries(controls)) {
  const value=number(initial[c.field]===undefined?c.initial:initial[c.field],c.lo,c.hi,'initial.'+c.field);
  state[c.field]=shaft[id]=quantize(value,c.lo,c.hi,c.step);
  state.winding[id]=(shaft[id]-c.lo)/c.pitch;
 }
 const sourceSettings=()=>({frequencyHz:state.frequencyHz,amplitudeV:state.amplitudeV,output:state.output});
 const circuit=createCircuit(L,R,sourceSettings());
 let armedAt=0,destroyed=false;
 state.scope=acquire(circuit,0,0,state);
 const alive=()=>{if(destroyed)throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active')throw Error('Session ended');};
 function rearm() {
  armedAt=state.t;
  state.scope=acquire(circuit,state.t,armedAt,state);
 }
 function turn(id,turns) {
  active();if(!Object.hasOwn(controls,id))return;
  number(turns,-MAX,MAX,'turns');
  const c=controls[id],previous=shaft[id],before=state[c.field];
  const accepted=clamp(turns,(c.lo-previous)/c.pitch,(c.hi-previous)/c.pitch);
  shaft[id]=clamp(previous+accepted*c.pitch,c.lo,c.hi);
  state[c.field]=quantize(shaft[id],c.lo,c.hi,c.step);
  state.winding[id]=(shaft[id]-c.lo)/c.pitch;
  if(before!==state[c.field]) {
   if(id==='frequency'||id==='amplitude')circuit.configure(state.t,sourceSettings());
   else if(state.running)rearm();
  }
 }
 function press(id) {
  active();
  if(id==='output') {
   state.output=!state.output;
   circuit.configure(state.t,sourceSettings());
  } else if(id==='run') {
   state.running=!state.running;
   if(state.running)rearm();
  }
 }
 function advance(seconds) {
  active();number(seconds,0,MAX_TIME-state.t,'seconds');
  if(!seconds)return;
  state.t+=seconds;
  if(state.running)state.scope=acquire(circuit,state.t,armedAt,state);
 }
 function read() {
  alive();
  return {output:state.output,running:state.running,frequencyHz:state.frequencyHz,amplitudeV:state.amplitudeV,
   timebaseIndex:state.timebaseIndex,ch1Index:state.ch1Index,ch2Index:state.ch2Index,
   timeDivUS:state.scope.timeDivUS,voltDiv:[...state.scope.vdiv],
   triggered:state.scope.triggered,complete:state.scope.complete,
   measurement:structuredClone(state.scope.measurement)};
 }
 function answer(action) {
  active();keys(action,['action','L','R'],'answer');
  if(action.action!==undefined&&action.action!=='answer')throw Error('Invalid answer action');
  const submittedL=number(action.L,-MAX,MAX,'L (mH)'),submittedR=number(action.R,-MAX,MAX,'R (ohms)');
  // Released score units/tolerances, without acquisition or procedure gates.
  const correct=Math.abs(submittedL-L)<=Math.max(2,.03*L)&&Math.abs(submittedR-R)<=Math.max(4,.03*R);
  state.result={correct,submitted:{L:submittedL,R:submittedR}};
  state.phase=correct?'success':'failed';return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
