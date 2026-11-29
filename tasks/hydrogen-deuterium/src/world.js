import {common,keys,number,integer} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp,quantize,detectedSpectrum,serialDigitize,gateMeasurement} from './physics.js';

export function createWorld(config) {
 const seed=common(config,'hydrogen-deuterium');
 const instrument=config.instrument??{};
 keys(instrument,['variant'],'instrument');
 const variant=instrument.variant??(seed%2?'bench':'module');
 if(!['bench','module'].includes(variant))throw Error('Invalid variant');
 const initial=config.initial??{};
 keys(initial,['power','source','slitUm','exposureS','left','right','zoom'],'initial');
 const bool=(v,f,name)=>{
  if(v===undefined)return f;
  if(typeof v!=='boolean')throw Error('Invalid '+name);
  return v;
 };
 const setting=(id,spec,f)=>initial[id]===undefined?f:
  quantize(number(initial[id],spec.min,spec.max,'initial.'+id),spec.quantum);
 const source=initial.source??'H+D';
 if(!['Ne','H+D','dark'].includes(source))throw Error('Invalid initial.source');

 // Sample, dispersion error and instrumental width stay closure-private.
 let randomState=seed>>>0;
 function random() {
  randomState=(randomState+0x6d2b79f5)>>>0;
  let x=randomState; x=Math.imul(x^(x>>>15),x|1);
  x^=x+Math.imul(x^(x>>>7),x|61);
  return ((x^(x>>>14))>>>0)/4294967296;
 }
 const fraction=.18+.43*random(), flux=210000+70000*random();
 const device=Object.freeze({
  hydrogenFlux:flux*(1-fraction),deuteriumFlux:flux*fraction,
  centerNm:656.55+.14*(random()-.5),
  dispersionNm:.0078+.0004*random(),
  sigmaNm:.009+.005*random(),temperatureK:4500+2500*random()
 });
 const targetRatio=device.deuteriumFlux/device.hydrogenFlux;
 const state={
  phase:'active',action_index:0,clicks:[],result:null,variant,
  t:0,lampSeconds:0,power:bool(initial.power,false,'initial.power'),source,
  slitUm:setting('slitUm',G.slit,120),exposureS:setting('exposureS',G.exposure,4),
  left:initial.left===undefined?400:integer(initial.left,0,1023,'initial.left'),
  right:initial.right===undefined?530:integer(initial.right,0,1023,'initial.right'),
  zoom:bool(initial.zoom,true,'initial.zoom'),
  baseline:0,baselineSet:false,frame:null,lastFrame:null,pending:null,serial:0
 };
 let destroyed=false;
 const alive=()=>{if(destroyed)throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active')throw Error('Session ended');};
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  const map={slit:['slitUm',G.slit],exposure:['exposureS',G.exposure],
   left:['left',G.cursor],right:['right',G.cursor]};
  if(!map[id])return false;
  const [key,spec]=map[id];
  state[key]=quantize(clamp(state[key]+turns*spec.pitch,spec.min,spec.max),spec.quantum);
  return true;
 }
 function press(id) {
  active();
  if(id==='power') {
   state.power=!state.power;state.lampSeconds=0;state.pending=null;
  } else if(id==='source') {
   const order=['Ne','H+D','dark'];
   state.source=order[(order.indexOf(state.source)+1)%order.length];
   state.pending=null;
  } else if(id==='zoom')state.zoom=!state.zoom;
  else if(id==='gate') {
   if(!state.power||!state.frame||state.pending)return false;
   state.baseline=gateMeasurement(state.frame,state.left,state.right).mean;
   state.baselineSet=true;
  } else if(id==='acquire') {
   if(!state.power||state.pending)return false;
   const t=state.exposureS;
   // Mean lamp brightness during a finite exposure, 2 s warm-up constant.
   const level=1-Math.exp(-state.lampSeconds/2)*2*(-Math.expm1(-t/2))/t;
   state.pending={source:state.source,slitUm:state.slitUm,
    exposureS:t,level,remaining:t+G.readoutSeconds};
  } else return false;
  return true;
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');
  state.t+=seconds;
  if(state.power)state.lampSeconds+=seconds;
  if(state.pending) {
   state.pending.remaining-=seconds;
   if(state.pending.remaining<=1e-9) {
    const p=state.pending;
    state.frame=serialDigitize(detectedSpectrum(p,device),random);
    state.lastFrame={source:p.source,slitUm:p.slitUm,exposureS:p.exposureS,
     serial:++state.serial};
    state.baseline=0;state.baselineSet=false;state.pending=null;
   }
  }
 }
 function read() {
  alive();
  const f=state.lastFrame;
  const center=clamp(Math.round((state.left+state.right)/2),64,960);
  return {
   power:state.power,source:state.source,slitUm:state.slitUm,
   exposureS:quantize(state.exposureS,.1),left:state.left,right:state.right,
   zoom:state.zoom,plot:state.zoom?[center-64,center+63]:[0,1023],
   status:!state.power?'OFF':state.pending?'EXPOSING':!f?'NO FRAME':
    (f.source!==state.source||f.slitUm!==state.slitUm||f.exposureS!==state.exposureS)?'HOLD':'READY',
   frame:f?{...f}:null,baseline:state.baseline,baselineSet:state.baselineSet,
   gate:state.power?gateMeasurement(state.frame,state.left,state.right,state.baseline):null,
   overload:state.power&&!!state.frame?.some(x=>x>=G.adcMax)
  };
 }
 function answer(action) {
  active();keys(action,['action','ratio'],'answer');
  if(action.action!=='answer')throw Error('Invalid answer action');
  const ratio=number(action.ratio,-Number.MAX_VALUE,Number.MAX_VALUE,'ratio');
  const correct=Math.abs(ratio-targetRatio)<=Math.max(G.ratioTolerance.absolute,
   G.ratioTolerance.relative*targetRatio);
  state.result={correct,submitted:{ratio},checks:{ratio:correct}};
  state.phase=correct?'success':'failed';
  return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
