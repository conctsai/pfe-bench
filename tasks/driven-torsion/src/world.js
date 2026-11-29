import {common,keys,number} from '../shared/validate.js';
import {G,layoutFor} from './geometry.js';
import {clamp,quantize,properties,resetAcquisition,settle,instrumentReading,TAU,
 toggleHold,turnCursor,changeRange,toggleSource} from './physics.js';

export function createWorld(config) {
 const seed=common(config,'driven-torsion');
 const instrument=config.instrument===undefined?{}:config.instrument;
 keys(instrument,['variant'],'instrument');
 const variant=instrument.variant===undefined?(seed%2?'bench':'module'):instrument.variant;
 if(!['bench','module'].includes(variant))throw Error('Invalid instrument.variant');
 const initial=config.initial===undefined?{}:config.initial;
 keys(initial,['frequencyHz','torqueMnM','power'],'initial');
 const frequencyHz=quantize(initial.frequencyHz === undefined ? .40 :
  number(initial.frequencyHz,G.frequency.min,G.frequency.max,'initial.frequencyHz'),G.frequency.resolution);
 const torqueMnM=quantize(initial.torqueMnM === undefined ? .80 :
  number(initial.torqueMnM,G.torque.min,G.torque.max,'initial.torqueMnM'),G.torque.resolution);
 const power=initial.power===undefined?false:initial.power;
 if(typeof power!=='boolean')throw Error('Invalid initial.power');

 let randomState=seed>>>0;
 function random() {
  randomState=(randomState+0x6d2b79f5)>>>0;
  let x=randomState;
  x=Math.imul(x^(x>>>15),x|1);
  x^=x+Math.imul(x^(x>>>7),x|61);
  return ((x^(x>>>14))>>>0)/4294967296;
 }
 // Solid brass rotor inertia from its physical radius/mass. The spring and
 // eddy-current brake vary between specimens and are NOT exposed to policy.
 const wheel=layoutFor(variant).wheel;
 const inertia=.5*wheel.massKg*(wheel.radius/1000)**2;
 const f0=.61+.28*random(), Q=6.5+5.5*random();
 const d=Object.freeze({inertia,stiffness:inertia*(TAU*f0)**2,damping:inertia*TAU*f0/Q});
 const target=properties(d);
 const state={
  phase:'active',action_index:0,clicks:[],result:null,variant,t:0,
  frequencyHz,torqueMnM,power,angleRad:0,velocityRadS:0,drivePhase:0,
  winding:{frequency:(frequencyHz-G.frequency.min)/G.frequency.perTurn,
   torque:(torqueMnM-G.torque.min)/G.torque.perTurn}
 };
 resetAcquisition(state);
 let destroyed=false;
 const alive=()=>{if(destroyed)throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active')throw Error('Session ended');};
 function turn(id,turns) {
  active(); number(turns,-20,20,'turns');
  if(id==='cursor'){turnCursor(state,turns);return true;}
  const spec=id==='frequency'?G.frequency:id==='torque'?G.torque:null;
  if(!spec)return false;
  const key=id==='frequency'?'frequencyHz':'torqueMnM';
  const next=quantize(clamp(state[key]+turns*spec.perTurn,spec.min,spec.max),spec.resolution);
  if(next!==state[key]) {
   state[key]=next; state.winding[id]=(next-spec.min)/spec.perTurn;
   resetAcquisition(state);
  }
  return true;
 }
 function press(id) {
  active();
  if(id==='hold'){toggleHold(state);return true;}
  if(id==='range'){changeRange(state);return true;}
  if(id==='source'){toggleSource(state);return true;}
  if(id!=='power')return false;
  state.power=!state.power;resetAcquisition(state);return true;
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');
  settle(state,seconds,d);
 }
 function read() {alive();return instrumentReading(state);}
 function answer(a) {
  active();keys(a,['action','frequency','Q'],'answer');
  if(a.action!=='answer')throw Error('Invalid answer.action');
  const frequency=number(a.frequency,-Number.MAX_VALUE,Number.MAX_VALUE,'frequency');
  const Q=number(a.Q,-Number.MAX_VALUE,Number.MAX_VALUE,'Q');
  const checks={
   frequency:Math.abs(frequency-target.frequency)<=G.tolerance.frequencyHz,
   Q:Math.abs(Q-target.Q)<=Math.max(G.tolerance.QAbsolute,G.tolerance.QRelative*target.Q)
  };
  const correct=checks.frequency&&checks.Q;
  state.result={correct,submitted:{frequency,Q},checks};
  state.phase=correct?'success':'failed';
  return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
