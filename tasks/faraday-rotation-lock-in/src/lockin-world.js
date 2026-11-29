import {common,keys,number} from '../shared/validate.js';
import {G} from './geometry.js';
import {AC} from './lockin-geometry.js';
import {clamp} from './physics.js';
import {advanceAC,readAC,emptyCycle,instantaneousPower} from './lockin-physics.js';

const observers=new WeakMap();
export function observeACMotion(state,callback){
 let set=observers.get(state);if(!set){set=new Set();observers.set(state,set);}set.add(callback);
 return ()=>{set.delete(callback);if(!set.size)observers.delete(state);};
}
export function createLockinWorld(config){
 const seed=common(config,'faraday-rotation');
 keys(config.instrument,['variant'],'instrument');
 if(config.instrument.variant!=='lock-in')throw Error('Invalid instrument.variant');
 const initial=config.initial===undefined?{}:config.initial;
 keys(initial,['currentA','analyzerDeg','power','polarity','phaseDeg','timeConstantS'],'initial');
 const val=(id,def,lo,hi)=>initial[id]===undefined?def:number(initial[id],lo,hi,'initial.'+id);
 const currentA=val('currentA',1,0,3),analyzerDeg=val('analyzerDeg',45,0,180);
 const phaseDeg=val('phaseDeg',0,-180,180),timeConstantS=val('timeConstantS',.5,.1,3);
 const power=initial.power===undefined?false:initial.power;
 if(typeof power!=='boolean')throw Error('Invalid initial.power');
 const polarity=val('polarity',1,-1,1);if(![-1,1].includes(polarity))throw Error('Invalid initial.polarity');
 // Same class of glass as the released task; unknowns stay closure-private.
 let randomState=seed>>>0;
 const random=()=>{
  randomState=(randomState+0x6d2b79f5)>>>0;let x=randomState;
  x=Math.imul(x^(x>>>15),x|1);x^=x+Math.imul(x^(x>>>7),x|61);
  return ((x^(x>>>14))>>>0)/4294967296;
 };
 const glass=Object.freeze({verdet:22+30*random(),offsetDeg:-11+22*random(),
  incidentUW:650+400*random(),darkUW:.5+1.1*random(),leakage:.0002+.0002*random(),coilPhaseDeg:43+35*random(),
  pickupUWperA:12+13*random(),pickupPhaseDeg:12+25*random()});
 const state={phase:'active',action_index:0,clicks:[],result:null,variant:'lock-in',t:0,
  currentA,analyzerDeg,power,polarity,phaseDeg,timeConstantS,
  // Starts from rest even if OUTPUT is initially selected; TTL oscillator
  // and source are on. These are physical filter states, not specimen data.
  envelopeA:0,rmsSquaredA:0,currentX:0,currentY:0,xUW:0,yUW:0,
  dcUW:instantaneousPower(analyzerDeg,0,glass),referenceUW:glass.incidentUW/19,
  cycle:emptyCycle(),completedCycles:0,
  winding:{current:currentA/AC.current.perTurn,analyzer:analyzerDeg/AC.analyzer.perTurn,
   phase:phaseDeg/AC.phase.perTurn,tau:(timeConstantS-AC.tau.min)/AC.tau.perTurn}};
 let destroyed=false;
 const alive=()=>{if(destroyed)throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active')throw Error('Session ended');};
 const notify=()=>{for(const callback of observers.get(state)??[])callback();};
 const properties={current:'currentA',analyzer:'analyzerDeg',phase:'phaseDeg',tau:'timeConstantS'};
 function turn(id,turns){
  active();number(turns,-20,20,'turns');if(!Object.hasOwn(properties,id))return false;
  const spec=AC[id],key=properties[id],next=clamp(state[key]+turns*spec.perTurn,spec.min,spec.max);
  if(next!==state[key]){state[key]=next;state.winding[id]=(next-(id==='tau'?spec.min:0))/spec.perTurn;notify();}
  return true;
 }
 function press(id){
  active();if(id==='power')state.power=!state.power;else if(id==='reverse')state.polarity=-state.polarity;else return false;
  notify();return true;
 }
 function advance(seconds){active();number(seconds,0,120,'seconds');advanceAC(state,seconds,glass);}
 function read(){alive();return readAC(state);}
 function answer(action){
  active();keys(action,['action','verdet'],'answer');if(action.action!=='answer')throw Error('Invalid answer action');
  const verdet=number(action.verdet,-Number.MAX_VALUE,Number.MAX_VALUE,'verdet');
  const correct=Math.abs(verdet-glass.verdet)<=Math.max(G.tolerance.absolute,G.tolerance.relative*glass.verdet);
  state.result={correct,submitted:{verdet},checks:{verdet:correct}};state.phase=correct?'success':'failed';
  return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;observers.delete(state);}};
}
