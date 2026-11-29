import {common,keys,number} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp,opticalPower,evolve,displayed} from './physics.js';

// Observers are not simulator state and cannot appear in a snapshot. Geometry
// is committed at the accepted control movement, independently of rendering.
const mechanicalObservers=new WeakMap();
export function observeMechanicalPose(state,callback){
 if(typeof callback!=='function')throw Error('Invalid mechanical observer');
 let listeners=mechanicalObservers.get(state);
 if(!listeners){listeners=new Set();mechanicalObservers.set(state,listeners);}
 listeners.add(callback);
 return ()=>{listeners.delete(callback);if(!listeners.size)mechanicalObservers.delete(state);};
}
function notifyMechanicalPose(state){
 for(const callback of mechanicalObservers.get(state)??[])callback();
}

export function createWorld(config) {
 const seed=common(config,'faraday-rotation');
 const instrument=config.instrument===undefined?{}:config.instrument;
 keys(instrument,['variant'],'instrument');
 const variant=instrument.variant===undefined?(seed%2?'bench':'module'):instrument.variant;
 if(!['bench','module'].includes(variant))throw Error('Invalid instrument.variant');
 const initial=config.initial===undefined?{}:config.initial;
 keys(initial,['currentA','analyzerDeg','power','polarity'],'initial');
 const currentA=initial.currentA===undefined?1.5:number(initial.currentA,0,5,'initial.currentA');
 const analyzerDeg=initial.analyzerDeg===undefined?40:number(initial.analyzerDeg,0,180,'initial.analyzerDeg');
 const power=initial.power===undefined?false:initial.power;
 if(typeof power!=='boolean')throw Error('Invalid initial.power');
 const polarity=initial.polarity===undefined?1:number(initial.polarity,-1,1,'initial.polarity');
 if(![-1,1].includes(polarity))throw Error('Invalid initial.polarity');

 let randomState=seed>>>0;
 const random=()=>{
  randomState=(randomState+0x6d2b79f5)>>>0;
  let x=randomState;
  x=Math.imul(x^(x>>>15),x|1);
  x^=x+Math.imul(x^(x>>>7),x|61);
  return ((x^(x>>>14))>>>0)/4294967296;
 };
 // Unknown glass and fixed reciprocal alignment offset stay closure-private.
 const glass=Object.freeze({
  verdet:22+30*random(),offsetDeg:-11+22*random(),
  incidentUW:650+400*random(),darkUW:.5+1.1*random(),leakage:.0002+.0002*random()
 });
 const coil=G.coils[variant];
 const coilA=power?currentA*polarity:0;
 const state={
  phase:'active',action_index:0,clicks:[],result:null,variant,t:0,
  power,polarity,currentA,analyzerDeg,coilA,
  opticalUW:opticalPower(analyzerDeg,coilA,coil,glass),
  winding:{current:currentA/G.current.perTurn,analyzer:analyzerDeg/G.analyzer.perTurn}
 };
 let destroyed=false;
 function alive(){if(destroyed)throw Error('World destroyed');}
 function active(){alive();if(state.phase!=='active')throw Error('Session ended');}
 function turn(id,turns){
  active();number(turns,-20,20,'turns');
  let changed=false;
  if(id==='current'){
   const next=clamp(state.currentA+turns*G.current.perTurn,0,5);
   changed=next!==state.currentA;state.currentA=next;
   state.winding.current=next/G.current.perTurn;
  }else if(id==='analyzer'){
   const next=clamp(state.analyzerDeg+turns*G.analyzer.perTurn,0,180);
   changed=next!==state.analyzerDeg;state.analyzerDeg=next;
   state.winding.analyzer=next/G.analyzer.perTurn;
  }else return false;
  if(changed)notifyMechanicalPose(state);
  return true;
 }
 function press(id){
  active();
  if(id==='power')state.power=!state.power;
  else if(id==='reverse')state.polarity=-state.polarity;
  else return false;
  notifyMechanicalPose(state);return true;
 }
 function advance(seconds){
  active();number(seconds,0,120,'seconds');
  Object.assign(state,evolve(state,seconds,coil,glass));state.t+=seconds;
 }
 function read(){alive();return displayed(state,coil);}
 function answer(action){
  active();keys(action,['action','verdet'],'answer');
  if(action.action!=='answer')throw Error('Invalid answer action');
  const verdet=number(action.verdet,-Number.MAX_VALUE,Number.MAX_VALUE,'verdet');
  const correct=Math.abs(verdet-glass.verdet)<=Math.max(G.tolerance.absolute,G.tolerance.relative*glass.verdet);
  state.result={correct,submitted:{verdet},checks:{verdet:correct}};
  state.phase=correct?'success':'failed';
  return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;mechanicalObservers.delete(state);}};
}
