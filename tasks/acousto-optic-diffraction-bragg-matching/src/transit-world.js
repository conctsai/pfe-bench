import {common,keys,number} from '../shared/validate.js';
import {T,slewBeam} from './transit-geometry.js';
import {clamp,quantize} from './physics.js';
import {makeTransitOptics,acquireScope,cursorSample,opticalPowers,strainAt} from './transit-physics.js';

export function createTransitWorld(config){
 const seed=common(config,'acousto-optic-diffraction');
 const instrument=keys(config.instrument??{},['design'],'instrument');
 if(instrument.design!==T.design)throw Error('Invalid instrument.design');
 let rng=seed>>>0;
 const random=()=>{rng=(rng+0x6d2b79f5)>>>0;let x=rng;x=Math.imul(x^(x>>>15),x|1);
  x^=x+Math.imul(x^(x>>>7),x|61);return ((x^(x>>>14))>>>0)/4294967296;};
 // Material and fixed CH2 latency remain closure-private. No initial override.
 const specimen=Object.freeze({speed:3300+1400*random(),delayUs:.45+.55*random(),coupling:.84+.14*random()});
 const model=makeTransitOptics(specimen.speed,specimen.coupling);
 const initial=keys(config.initial??{},['powerW','widthUs','beamMm','timebaseUs','cursorAUs','cursorBUs','laser','run'],'initial');
 const setting=(key,fallback,spec)=>quantize(initial[key]===undefined?fallback:
  number(initial[key],spec.min,spec.max,'initial.'+key),spec.resolution);
 const flag=key=>{if(initial[key]!==undefined&&typeof initial[key]!=='boolean')throw Error('Invalid initial.'+key);return initial[key]??false;};
 const state={design:T.design,variant:T.design,phase:'active',action_index:0,clicks:[],result:null,t:0,
  powerW:setting('powerW',.46,T.amplitude),widthUs:setting('widthUs',1.5,T.width),
  beamMm:setting('beamMm',14+12*random(),T.beam),timebaseUs:setting('timebaseUs',2,T.timebase),
  cursorAUs:setting('cursorAUs',0,T.cursorA),cursorBUs:setting('cursorBUs',8,T.cursorB),
  laser:flag('laser'),run:flag('run'),buttonTravel:{laser:0,run:0,pulse:0},winding:{},scopeSequence:0};
 state.beamSetMm=state.beamMm;
 const controlKeys={amplitude:'powerW',width:'widthUs',beam:'beamSetMm',timebase:'timebaseUs',cursorA:'cursorAUs',cursorB:'cursorBUs'};
 for(const [id,key] of Object.entries(controlKeys))state.winding[id]=(state[key]-T[id].min)/T[id].pitch;
 let runEpochS=state.run?0:null,destroyed=false,armedAfterS=0,capture=null,captureKey=null;
 let revision=0,lastReadRevision=-1,cached=null;
 const history=[],singles=[];
 function alive(){if(destroyed)throw Error('World destroyed');}
 function active(){alive();if(state.phase!=='active')throw Error('Session ended');}
 function remember(){
  const h={timeS:state.t,beamMm:state.beamMm,beamSetMm:state.beamSetMm,
   powerW:state.powerW,widthUs:state.widthUs,laser:state.laser,run:state.run,runEpochS};
  if(history.at(-1)?.timeS===state.t)history[history.length-1]=h;else history.push(h);
  revision++;
 }
 remember();
 function beforeState(timeS){
  if(timeS<0)return {beamMm:history[0].beamMm,laser:false};
  let lo=0,hi=history.length-1;
  while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(history[mid].timeS<=timeS)lo=mid;else hi=mid-1;}
  const h=history[lo];return {beamMm:slewBeam(h.beamMm,h.beamSetMm,Math.max(0,timeS-h.timeS)),laser:h.laser};
 }
 // Only enumerate pulses intersecting a short physical acquisition window.
 // Long waits do not march or fabricate hundreds of thousands of cycles.
 function pulsesBetween(lo,hi){
  const out=singles.filter(p=>p.timeS>=lo-1e-12&&p.timeS<=hi+1e-12),period=T.pulse.periodUs*1e-6;
  for(let j=0;j<history.length;j++){
   const h=history[j],end=history[j+1]?.timeS??Infinity;if(!h.run||h.timeS>hi)continue;
   const a=Math.max(0,Math.ceil((Math.max(lo,h.timeS)-h.runEpochS)/period-1e-8));
   const b=Math.floor((Math.min(hi,end-1e-11)-h.runEpochS)/period+1e-8);
   for(let i=a;i<=b;i++)out.push({timeS:h.runEpochS+i*period,powerW:h.powerW,widthUs:h.widthUs});
  }
  return out.sort((a,b)=>a.timeS-b.timeS);
 }
 function lastTrigger(bound){
  let last=null;const period=T.pulse.periodUs*1e-6;
  for(const p of singles)if(p.timeS<=bound+1e-12&&(!last||p.timeS>last.timeS))last=p;
  for(let j=0;j<history.length;j++){
   const h=history[j],end=history[j+1]?.timeS??Infinity;if(!h.run)continue;
   const n=Math.floor((Math.min(bound,end-1e-11)-h.runEpochS)/period+1e-8),timeS=h.runEpochS+n*period;
   if(n>=0&&timeS>=h.timeS-1e-12&&timeS<=bound+1e-12&&(!last||timeS>last.timeS))last={timeS,powerW:h.powerW,widthUs:h.widthUs};
  }
  return last;
 }
 function triggerOrdinal(bound){
  let count=singles.filter(p=>p.timeS<=bound+1e-12).length;const period=T.pulse.periodUs*1e-6;
  for(let j=0;j<history.length;j++){
   const h=history[j],end=history[j+1]?.timeS??Infinity;if(!h.run)continue;
   const a=Math.max(0,Math.ceil((h.timeS-h.runEpochS)/period-1e-8));
   const b=Math.floor((Math.min(bound,end-1e-11)-h.runEpochS)/period+1e-8);
   count+=Math.max(0,b-a+1);
  }
  return count;
 }
 const readyAt=()=>{const last=lastTrigger(state.t);return last?last.timeS+T.pulse.periodUs*1e-6:state.t;};
 function updateAcquisition(){
  const complete=lastTrigger(state.t-T.scope.maxUs*1e-6);
  const trigger=complete&&complete.timeS>=armedAfterS-1e-12?complete:lastTrigger(state.t);
  if(!trigger||trigger.timeS<armedAfterS-1e-12)return;
  const through=Math.min(T.scope.maxUs,(state.t-trigger.timeS)*1e6);
  const index=Math.floor((through-T.scope.minUs)/T.scope.sampleUs+1e-6),key=trigger.timeS+':'+index;
  if(key===captureKey)return;
  state.scopeSequence=triggerOrdinal(trigger.timeS);
  const pulses=pulsesBetween(trigger.timeS-40e-6,Math.min(state.t,trigger.timeS+T.scope.maxUs*1e-6));
  capture=acquireScope({model,pulses,triggerS:trigger.timeS,untilS:state.t,delayUs:specimen.delayUs,beforeState});
  capture.positionMm=quantize(beforeState(trigger.timeS).beamMm,T.beam.resolution);
  captureKey=key;revision++;
 }
 function turn(id,turns){
  active();number(turns,-20,20,'turns');const key=controlKeys[id];if(!key)return false;
  const spec=T[id];state[key]=quantize(clamp(state[key]+turns*spec.pitch,spec.min,spec.max),spec.resolution);
  state.winding[id]=(state[key]-spec.min)/spec.pitch;
  if(['amplitude','width','beam'].includes(id))remember();else revision++;
  return true;
 }
 function press(id){
  active();if(!Object.hasOwn(state.buttonTravel,id))return false;
  state.buttonTravel[id]=T.button.travelMm;
  if(id==='laser'){state.laser=!state.laser;remember();}
  else if(id==='run'){
   if(!state.run){runEpochS=Math.max(state.t,readyAt());armedAfterS=runEpochS;capture=null;captureKey=null;}
   state.run=!state.run;remember();
  }else if(!state.run&&state.t+1e-12>=readyAt()){
   singles.push({timeS:state.t,powerW:state.powerW,widthUs:state.widthUs});
   armedAfterS=state.t;capture=null;captureKey=null;
  }
  revision++;updateAcquisition();return true;
 }
 function advance(seconds){
  active();number(seconds,0,120,'seconds');
  state.beamMm=slewBeam(state.beamMm,state.beamSetMm,seconds);state.t+=seconds;
  for(const id of Object.keys(state.buttonTravel)){
   const d=state.buttonTravel[id]*Math.exp(-seconds/T.button.returnTauS);state.buttonTravel[id]=d<1e-7?0:d;
  }
  revision++;updateAcquisition();
 }
 function read(){
  alive();if(lastReadRevision===revision)return cached;
  const pulses=pulsesBetween(state.t-40e-6,state.t),powers=opticalPowers(model,pulses,state.t,state.beamMm,state.laser);
  const sample=t=>capture?cursorSample(capture,t):{rfV:null,pdV:null};
  const a=sample(state.cursorAUs),b=sample(state.cursorBUs),last=lastTrigger(state.t);
  cached=Object.freeze({powerW:state.powerW,widthUs:state.widthUs,frequencyMHz:T.frequencyMHz,
   laser:state.laser,run:state.run,beamSetMm:state.beamSetMm,beamMm:quantize(state.beamMm,T.beam.resolution),
   moving:Math.abs(state.beamMm-state.beamSetMm)>.005,timebaseUs:state.timebaseUs,
   cursorAUs:state.cursorAUs,cursorBUs:state.cursorBUs,deltaUs:quantize(state.cursorBUs-state.cursorAUs,.01),
   aRfV:a.rfV,aPdV:a.pdV,bRfV:b.rfV,bPdV:b.pdV,
   peakRfV:capture?.peakRfV??null,peakPdV:capture?.peakPdV??null,captureMm:capture?.positionMm??null,
   scopeStatus:!capture?'WAIT TRIG':!capture.complete?'ACQUIRING':capture.clipped?'ADC CLIP':state.run?'RUN':'STOP / STORED',
   scopeSequence:state.scopeSequence,scope:capture,
   pulseAgeUs:last?(state.t-last.timeS)*1e6:null,triggerReady:!state.run&&state.t+1e-12>=readyAt(),
   scene:{orders:model.orders.map((o,i)=>({...o,powerMw:powers[i]})),
    envelope:Array.from({length:100},(_,i)=>({xMm:(i+.5)*.5,amplitude:strainAt(model,pulses,state.t,(i+.5)*.5)}))}});
  lastReadRevision=revision;return cached;
 }
 function answer(a){
  active();keys(a,['action','speed'],'answer');if(a.action!=='answer')throw Error('Invalid answer action');
  const speed=number(a.speed,-Number.MAX_VALUE,Number.MAX_VALUE,'speed');
  const ok=Math.abs(speed-specimen.speed)<=T.toleranceRelative*specimen.speed;
  state.result={correct:ok,submitted:{speed},checks:{speed:ok}};state.phase=ok?'success':'failed';
  return structuredClone(state.result);
 }
 updateAcquisition();
 return {state,read,turn,press,advance,answer,destroy(){destroyed=true;}};
}
