import {common,keys,number} from '../shared/validate.js';
import {G} from './geometry.js';
import {randomSource,stokesEinstein,clamp,quantize} from './physics.js';
import {S,scatteringVector} from './light-scattering-geometry.js';
import {stationaryField,diffuseField,sampleDetector,intensityCorrelations} from './light-scattering-physics.js';

export function createScatteringWorld(config) {
 const seed=common(config,'brownian-diffusion');
 keys(config.instrument,['design'],'instrument');
 if(config.instrument.design!=='light-scattering') throw Error('Invalid design');
 const initial=config.initial===undefined?{}:config.initial;
 keys(initial,['power','shutter','angleDeg','periodMs','cursorA','cursorB'],'initial');
 const setting=(key,fallback,r)=>{
  const v=initial[key]===undefined?fallback:number(initial[key],r.min,r.max,'initial.'+key);
  if(Math.abs(v-quantize(v,r.step))>1e-8) throw Error('Unrepresentable initial.'+key);
  return v;
 };
 const boolean=(key)=>{
  const v=initial[key]===undefined?false:initial[key];
  if(typeof v!=='boolean') throw Error('Invalid initial.'+key); return v;
 };
 const state={phase:'active',action_index:0,clicks:[],result:null,design:'light-scattering',
  power:boolean('power'),shutter:boolean('shutter'),t:0,
  angleDeg:setting('angleDeg',60,S.angle),periodMs:setting('periodMs',.25,S.period),
  cursorA:setting('cursorA',1,S.cursor),cursorB:setting('cursorB',128,S.cursor),
  traceStart:0,sampleCount:0,acquisitionS:0,recording:false,clipped:0,message:'READY',winding:{}};
 const controls={angle:['angleDeg',S.angle],period:['periodMs',S.period],
  cursorA:['cursorA',S.cursor],cursorB:['cursorB',S.cursor],review:['traceStart',S.review]};
 for(const [id,[key,r]] of Object.entries(controls)) state.winding[id]=state[key]/r.pitch;
 // Exactly the legacy sample distribution and parameter draw order. Neither
 // the specimen nor the field rate is a public state/readout property.
 const rng=randomSource(seed);
 const diffusion=stokesEinstein(G.temperatureK,.00085+.00008*rng.uniform(),.37+.24*rng.uniform());
 let field=stationaryField(S.channels,rng.normal);
 let data=Array.from({length:S.channels},()=>new Float64Array(S.bufferSamples));
 let preview=null, pending=0, destroyed=false, revision=0, cachedRevision=-1, correlations=null;
 const rate=()=>diffusion*scatteringVector(state.angleDeg).reduce((sum,v)=>sum+v*v,0);
 const dt=()=>state.periodMs*.001;
 function alive(){if(destroyed)throw Error('World destroyed');}
 function active(){alive();if(state.phase!=='active')throw Error('Session ended');}
 function stop() {
  if(pending>1e-12) diffuseField(field,pending,rate(),rng.normal);
  pending=0;state.recording=false;
 }
 function clear() {
  stop();state.sampleCount=0;state.acquisitionS=0;state.traceStart=0;state.winding.review=0;
  state.clipped=0;revision++;
 }
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  if(!controls[id] || (id==='review' && state.recording))return false;
  const [key,r]=controls[id], max=id==='review'?Math.max(0,state.sampleCount-S.traceSamples):r.max;
  const value=clamp(quantize(state[key]+turns*r.pitch,r.step),r.min,max);
  if(value!==state[key] && ['angle','period'].includes(id)) {
   clear();
   // The angular increment is much wider than a speckle's coherence angle
   // (1 mm illumination diameter). New angular modes are stationary, not a
   // continuation of the old detector's spatial mode. No observation is made.
   if(id==='angle'){field=stationaryField(S.channels,rng.normal);preview=null;}
  }
  state[key]=value;state.winding[id]=value/r.pitch;state.message='READY';return true;
 }
 function press(id) {
  active();
  if(id==='power'){stop();state.power=!state.power;state.message=state.power?'READY':'POWER OFF';}
  else if(id==='shutter'){clear();state.shutter=!state.shutter;preview=null;state.message=state.shutter?'SHUTTER OPEN':'SHUTTER CLOSED';}
  else if(id==='clear'){clear();state.message='BUFFER EMPTY';}
  else if(id==='record') {
   if(state.recording){stop();state.message='HELD';}
   else if(!state.power || !state.shutter) state.message='POWER ON / OPEN SHUTTER';
   else {clear();state.recording=true;state.message='ACQUIRING';}
  }else return false;
  return true;
 }
 function capture() {
  const observation=sampleDetector(field,dt(),rate(),rng.normal,S,true);
  preview=Array.from(observation.volts);
  for(let j=0;j<S.channels;j++)data[j][state.sampleCount]=observation.volts[j];
  state.clipped+=observation.clipped;state.sampleCount++;revision++;
  state.traceStart=Math.max(0,state.sampleCount-S.traceSamples);state.winding.review=state.traceStart/S.review.pitch;
  if(state.sampleCount===S.bufferSamples){state.recording=false;state.message='BUFFER FULL / HELD';}
 }
 function idle(seconds) {
  // Ignore sub-nanosecond floating-point remainder at an exact buffer end.
  if(seconds<=1e-9)return;
  preview=Array.from(sampleDetector(field,seconds,rate(),rng.normal,S,state.power&&state.shutter).volts);
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');state.t=Number((state.t+seconds).toFixed(12));
  if(state.recording) {
   pending+=seconds;
   while(state.recording && pending+1e-11>=dt()) {
    pending=Math.max(0,pending-dt());capture();
   }
   state.acquisitionS=quantize(state.sampleCount*dt()+(state.recording?pending:0),.000001);
   if(!state.recording){idle(pending);pending=0;}
  }else idle(seconds);
 }
 function read() {
  alive();
  if(cachedRevision!==revision) {
   correlations=intensityCorrelations(data,state.sampleCount,S.maxLag);cachedRevision=revision;
  }
  const row=n=>{
   const r=correlations.rows[n];
   return {lag:n,tauMs:quantize(n*state.periodMs,.000001),pairs:r.pairs,
    excess:r.excess===null?null:quantize(r.excess,.00001)};
  };
  const end=Math.min(state.sampleCount,state.traceStart+S.traceSamples), trace=[];
  for(let i=state.traceStart;i<end;i++)trace.push({sample:i,timeMs:quantize((i+1)*state.periodMs,.000001),voltage:quantize(data[0][i],S.adcStepV)});
  const speckles=state.sampleCount?data.map(a=>a[Math.max(0,end-1)]):preview;
  return {power:state.power,shutter:state.shutter,angleDeg:state.angleDeg,
   wavelengthNm:S.wavelengthNm,mediumIndex:S.mediumIndex,channels:S.channels,temperatureK:S.temperatureK,
   periodMs:state.periodMs,apertureUs:S.exposureS*1e6,clockS:state.t,acquisitionS:state.acquisitionS,
   recording:state.recording,sampleCount:state.sampleCount,capacity:S.bufferSamples,
   cursorA:state.cursorA,cursorB:state.cursorB,a:row(state.cursorA),b:row(state.cursorB),
   traceStart:state.traceStart,trace,curve:correlations.rows.map(r=>row(r.lag)),
   meanV:correlations.meanV===null?null:quantize(correlations.meanV,.0001),
   speckles:speckles?[...speckles]:null,clipped:state.clipped,status:state.message};
 }
 function answer(action) {
  active();keys(action,['action','diffusion'],'answer');
  if(action.action!=='answer')throw Error('Invalid answer action');
  const value=number(action.diffusion,-Number.MAX_VALUE,Number.MAX_VALUE,'diffusion');
  const ok=Math.abs(value-diffusion)<=Math.max(G.tolerance.absolute,G.tolerance.relative*diffusion);
  state.result={correct:ok,submitted:{diffusion:value},checks:{diffusion:ok}};
  state.phase=ok?'success':'failed';return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;data=[];}};
}
