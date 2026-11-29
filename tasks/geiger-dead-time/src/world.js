import {common, keys, number, integer} from '../shared/validate.js';
import {G} from './geometry.js';
import {createCoupledWorld} from './coupled-world.js';
import {clamp, randomStream, eventCounter, quantizeTime, decayingCounter, ACTIVATED_HALF_LIVES, geometricCollection} from './physics.js';

export function createWorld(config) {
 if(config.instrument?.design==='activated-geometry')return createCoupledWorld(config);
 const seed=common(config,'geiger-dead-time');
 const instrument=config.instrument??{};
 keys(instrument,['variant','design'],'instrument');
 const hardened=instrument.design==='activated-geometry';
 if(instrument.design!==undefined&&!hardened)throw Error('Invalid design');
 const variant=instrument.variant??(seed%2?'bench':'module');
 if(!['bench','module'].includes(variant)) throw Error('Invalid variant');
 const initial=config.initial??{};
 keys(initial,['power','sourceA','sourceB','gateSeconds','distanceAmm','distanceBmm','voltageV'],'initial');
 const bool=(key,fallback)=>{
  if(initial[key]===undefined) return fallback;
  if(typeof initial[key]!=='boolean') throw Error('Invalid initial.'+key);
  return initial[key];
 };
 const gateSeconds=initial.gateSeconds===undefined?60:
  integer(initial.gateSeconds,G.gateMin,G.gateMax,'initial.gateSeconds');

 // Specimen and intensities stay closure-private, never in state/read/audit.
 const specimenRandom=randomStream(seed);
 const detector={deadSeconds:(125+110*specimenRandom())*1e-6,
  background:8+20*specimenRandom(), a:1200+1100*specimenRandom(),
  b:1400+1200*specimenRandom()};
 const eventRandom=randomStream((seed^0x8da6b343)>>>0);
 const init=(k,d,l,h)=>number(initial[k]===undefined?d:initial[k],l,h,'initial.'+k);
 const state={hardened,distanceAmm:init('distanceAmm',85,25,120),distanceBmm:init('distanceBmm',95,25,120),voltageV:init('voltageV',760,650,1150),phase:'active',action_index:0,clicks:[],result:null,variant,
  t:0,power:bool('power',true),sourceA:bool('sourceA',false),
  sourceB:bool('sourceB',false),gateSeconds,running:false,
  count:0,elapsed:0,mode:null,status:'READY',
  winding:{gate:(gateSeconds-G.gateMin)/G.gatePitch}};
 let counter=null, destroyed=false;
 const mode=()=>state.sourceA?(state.sourceB?'AB':'A'):(state.sourceB?'B':'BG');
 const alive=()=>{if(destroyed) throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active') throw Error('Session ended');};

 function turn(id,turns) {
  active(); number(turns,-20,20,'turns');
  if(state.running)return false;
  if(hardened&&['distanceA','distanceB','voltage'].includes(id)) {
   const key=id==='voltage'?'voltageV':id+'mm',pitch=id==='voltage'?100:20;
   state[key]=clamp(state[key]+turns*pitch,id==='voltage'?650:25,id==='voltage'?1150:120);return true;
  }
  if(id!=='gate') return false;
  state.gateSeconds=clamp(Math.round(state.gateSeconds+turns*G.gatePitch),
   G.gateMin,G.gateMax);
  state.winding.gate=(state.gateSeconds-G.gateMin)/G.gatePitch;
  return true;
 }
 function latch(status) {
  state.running=false;state.status=status;
  counter=null;
 }
 function press(id) {
  active();
  if(id==='power') {
   state.power=!state.power;
   if(state.running) {state.running=false;state.status='ABORT';counter=null;}
   return true;
  }
  if(!state.power) return false;
  if(id==='start') {
   if(state.running) latch('HALT');
   else {
    state.count=0;state.elapsed=0;state.mode=mode();state.running=true;
    state.status='RUN';
    // Independent Poisson contributions superpose to a Poisson input stream.
    const rate=detector.background+(state.sourceA?detector.a:0)+(state.sourceB?detector.b:0);
    if(hardened) {
     const efficiency=1/(1+Math.exp(-(state.voltageV-790)/25));
     const tau=detector.deadSeconds*Math.exp((950-state.voltageV)/180);
     counter=decayingCounter(detector.background*efficiency,
      state.sourceA?detector.a*geometricCollection(state.distanceAmm)*efficiency:0,
      state.sourceB?detector.b*geometricCollection(state.distanceBmm)*efficiency:0,state.t,tau,eventRandom);
    } else counter=eventCounter(rate,detector.deadSeconds,eventRandom);
   }
   return true;
  }
  // Flux gates and clock preset are interlocked during an integration.
  if(state.running) return false;
  if(id==='sourceA') state.sourceA=!state.sourceA;
  else if(id==='sourceB') state.sourceB=!state.sourceB;
  else if(id==='reset') {
   state.count=0;state.elapsed=0;state.mode=null;state.status='READY';
  } else return false;
  return true;
 }
 function advance(seconds) {
  active(); number(seconds,0,120,'seconds');
  if(state.power&&state.running) {
   const dt=Math.min(seconds,Math.max(0,state.gateSeconds-state.elapsed));
   const reading=counter.advance(dt);
   state.count=reading.count;state.elapsed=reading.time;
   if(state.elapsed>=state.gateSeconds) latch('DONE');
  }
  state.t+=seconds;
 }
 function read() {
  alive();
  const time=quantizeTime(state.elapsed);
  return {power:state.power,running:state.running,sourceA:state.sourceA,
   sourceB:state.sourceB,selection:mode(),mode:state.mode,status:state.status,
   gateSeconds:state.power?state.gateSeconds:null,
   count:state.power?Math.min(state.count,G.countMax):null,
   overflow:state.count>G.countMax,time:state.power?time:null,
   ...(hardened?{hardened:true,distanceAmm:Math.round(state.distanceAmm),distanceBmm:Math.round(state.distanceBmm),voltageV:Math.round(state.voltageV),targetVoltageV:950,
    halfLivesS:ACTIVATED_HALF_LIVES,ageS:quantizeTime(state.t)}:{})};
 }
 function answer(action) {
  active();keys(action,['action','deadTime'],'answer');
  if(action.action!=='answer') throw Error('Invalid answer action');
  const value=number(action.deadTime,-Number.MAX_VALUE,Number.MAX_VALUE,'deadTime');
  const trueUS=detector.deadSeconds*1e6;
  const ok=Math.abs(value-trueUS)<=Math.max(G.toleranceUS,G.toleranceFraction*trueUS);
  state.result={correct:ok,submitted:{deadTime:value},checks:{deadTime:ok}};
  state.phase=ok?'success':'failed';
  return structuredClone(state.result);
 }
 return {state,read,turn,press,advance,answer,destroy(){destroyed=true;counter=null;}};
}
