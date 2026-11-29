import {common,keys,number,integer} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp,quantize,evolve,cycleTrace,digitize,steady} from './physics.js';

export function createWorld(config) {
 const seed=common(config,'bridge-rectifier');
 const instrument=keys(config.instrument??{},['variant'],'instrument');
 const variant=instrument.variant??(seed%2?'bench':'module');
 if(!['bench','module'].includes(variant)) throw Error('Invalid variant');
 let rng=seed>>>0;
 const random=()=>{rng=(rng+0x6d2b79f5)>>>0;let x=rng;x=Math.imul(x^(x>>>15),x|1);x^=x+Math.imul(x^(x>>>7),x|61);return ((x^(x>>>14))>>>0)/4294967296;};
 const plate=Object.freeze({voltage:8+Math.floor(random()*5),frequency:random()<.5?50:60,
  resistanceOhm:[470,680,820,1000][Math.floor(random()*4)],capacitanceUF:[10,15,22,33][Math.floor(random()*4)]});
 const device=Object.freeze({resistanceOhm:plate.resistanceOhm*(.96+.08*random()),
  capacitanceF:plate.capacitanceUF*1e-6*(.92+.16*random()),forwardV:.62+.1*random(),sourceOhm:3+3*random()});
 const initial=keys(config.initial??{},['voltage','frequency','power','links','voltsIndex','timeIndex','offset','coupling','measure'],'initial');
 const boolean=(v,f,name)=>{if(v===undefined)return f;if(typeof v!=='boolean')throw Error('Invalid '+name);return v;};
 const links={}; keys(initial.links??{},G.links,'initial.links');
 for(const id of G.links) links[id]=boolean(initial.links?.[id],false,'initial.links.'+id);
 const voltage=initial.voltage===undefined?6:number(initial.voltage,4,14,'initial.voltage');
 const frequency=initial.frequency===undefined?50:number(initial.frequency,40,80,'initial.frequency');
 const voltsIndex=initial.voltsIndex===undefined?5:integer(initial.voltsIndex,0,5,'initial.voltsIndex');
 const timeIndex=initial.timeIndex===undefined?1:integer(initial.timeIndex,0,4,'initial.timeIndex');
 const coupling=initial.coupling??'DC'; if(!['DC','AC'].includes(coupling))throw Error('Invalid coupling');
 const state={phase:'active',action_index:0,clicks:[],result:null,variant,plate,t:0,
  voltage:quantize(voltage,.01),frequency:quantize(frequency,.1),links,
  power:boolean(initial.power,false,'initial.power'),voltsIndex,timeIndex,voltsPosition:voltsIndex,timePosition:timeIndex,
  offset:initial.offset===undefined?0:quantize(number(initial.offset,-20,20,'initial.offset'),.01),coupling,
  measure:boolean(initial.measure,false,'initial.measure'),elapsed:0,message:'WIRE WITH OUTPUT OFF'};
 let dynamic={time:0,voltage:0,lowpass:0}, memory=[], destroyed=false;
 const complete=Object.fromEntries(G.links.map(k=>[k,true]));
 // The required operating point is closure-private. The engraved plate exposes only nominal settings.
 const target=steady({...state,voltage:plate.voltage,frequency:plate.frequency,links:complete,power:true},device);
 const active=()=>{if(destroyed)throw Error('World destroyed');if(state.phase!=='active')throw Error('Session ended');};
 function invalidate() {state.elapsed=0;memory=[];}
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');let old;
  if(id==='voltage') {old=state.voltage;state.voltage=quantize(clamp(old+2*turns,4,14),.01);}
  else if(id==='frequency') {old=state.frequency;state.frequency=quantize(clamp(old+10*turns,40,80),.1);}
  else if(id==='offset') {old=state.offset;state.offset=quantize(clamp(old+4*turns,-20,20),.01);}
  else if(id==='volts') {state.voltsPosition=clamp(state.voltsPosition+4*turns,0,5);state.voltsIndex=Math.round(state.voltsPosition);}
  else if(id==='time') {state.timePosition=clamp(state.timePosition+4*turns,0,4);state.timeIndex=Math.round(state.timePosition);}
  else return false;
  invalidate();state.message='ACQUIRE';return true;
 }
 function press(id) {
  active();
  if(G.links.includes(id)) {
   if(state.power) {state.message='OUTPUT OFF BEFORE WIRING';return false;}
   state.links[id]=!state.links[id];
   // The physics retains capacitor charge; OPEN connects a finite discharge resistor.
   invalidate();state.message='WIRE WITH OUTPUT OFF';
  } else if(id==='power') {state.power=!state.power;invalidate();state.message=state.power?'ACQUIRE':'OUTPUT OFF';}
  else if(id==='coupling') {state.coupling=state.coupling==='DC'?'AC':'DC';invalidate();state.message='ACQUIRE';}
  else if(id==='measure') state.measure=!state.measure;
  else return false;
  return true;
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');
  if(seconds===0)return;
  dynamic=evolve(state,device,dynamic,seconds,.15);
  memory=memory.concat(dynamic.trace).filter(p=>p.t>=dynamic.time-.15-1e-10);
  state.t=dynamic.time;state.elapsed+=seconds;
  if(state.elapsed>=.15)state.message=state.power?'RUN / LINE TRIGGER':'OUTPUT OFF';
 }
 function read() {
  if(destroyed)throw Error('World destroyed');
  const raw=cycleTrace(memory,state.frequency,state.t);
  const acquired=state.elapsed>=.15&&raw.length>=2040;
  const adc=digitize(acquired?raw:[],state,G.scope);
  const spanS=10*G.scope.timesMs[state.timeIndex]*.001;
  const end=Math.floor((state.t+1e-9)*state.frequency)/state.frequency;
  const sweep=acquired?memory.filter(p=>p.t>=end-spanS&&p.t<=end+1e-10):[];
  const sweepADC=digitize(sweep,state,G.scope),clipped=adc.clipped||sweepADC.clipped;
  // These are precisely the calibrated display values and actual ADC acquisition, not physical targets.
  return {plate:{...plate},power:state.power,sourceRmsV:state.voltage,frequencyHz:state.frequency,
   links:{...state.links},voltsIndex:state.voltsIndex,timeIndex:state.timeIndex,
   vDiv:G.scope.volts[state.voltsIndex],timeMs:G.scope.timesMs[state.timeIndex],offsetV:state.offset,
   coupling:state.coupling,measure:state.measure,status:state.message,acquired,clipped,
   meanV:acquired&&state.measure&&!clipped?adc.meanV:null,ppV:acquired&&state.measure&&!clipped?adc.ppV:null,
   samples:sweepADC.values,sampleTimesMs:sweep.map(p=>(p.t-end+spanS)*1000),adcQuantumV:adc.quantumV};
 }
 function answer(a) {
  active();keys(a,['action','dc','ripple'],'answer');
  if(a.action!=='answer')throw Error('Expected answer action');
  const dc=number(a.dc,-Number.MAX_VALUE,Number.MAX_VALUE,'dc');
  const ripple=number(a.ripple,-Number.MAX_VALUE,Number.MAX_VALUE,'ripple');
  const checks={dc:Math.abs(dc-target.mean)<=G.tolerances.dc,ripple:Math.abs(ripple-target.pp)<=G.tolerances.ripple,
   circuit:state.power&&G.links.every(k=>state.links[k]),
   condition:Math.abs(state.voltage-plate.voltage)<.015&&Math.abs(state.frequency-plate.frequency)<.051,
   settled:state.elapsed>=.15};
  const correct=Object.values(checks).every(Boolean);
  state.result={correct,submitted:{dc,ripple},checks};state.phase=correct?'success':'failed';
  return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
