import {common,keys,number} from '../shared/validate.js';
import {ANSWER_TOLERANCE} from './world.js';
import {H} from './traction-geometry.js';
import {quantize,clamp} from './physics.js';

export function setup(config,design,extraInitial=[]) {
 const seed=common(config,'incline-friction');
 keys(config.instrument??{},['design'],'instrument');
 if(config.instrument?.design!==design)throw Error('Invalid design');
 const initial=config.initial??{};
 keys(initial,['angleDeg','blockMm','velocityMmS','specimen',...extraInitial],'initial');
 if(initial.angleDeg!==undefined)number(initial.angleDeg,0,0,'locked angle');
 if(initial.velocityMmS!==undefined)number(initial.velocityMmS,0,0,'resting initial condition');
 const sMm=initial.blockMm===undefined?95:number(initial.blockMm,H.min,H.max,'initial.blockMm');
 const specimen=initial.specimen??'A';if(!['A','B'].includes(specimen))throw Error('Invalid specimen');
 // Exactly the legacy seeded A/B contact pair. It remains in the world closure,
 // never in the state, controls, calibration, display or measurement policy.
 let rng=seed>>>0;
 const random=()=>{rng=(rng+0x6d2b79f5)>>>0;let x=rng;x=Math.imul(x^(x>>>15),x|1);x^=x+Math.imul(x^(x>>>7),x|61);return ((x^(x>>>14))>>>0)/4294967296;};
 const shoes={A:{mu_s:.34+.16*random(),mu_k:.18+.09*random()},B:{mu_s:.48+.17*random(),mu_k:.29+.12*random()}};
 return {initial,sMm,specimen,contact:Object.freeze(shoes[specimen])};
}
export function submitAnswer(state,contact,action) {
 keys(action,['action','mu_s','mu_k'],'answer');
 if(action.action!==undefined&&action.action!=='answer')throw Error('Invalid answer action');
 const mu_s=number(action.mu_s,-Number.MAX_VALUE,Number.MAX_VALUE,'mu_s');
 const mu_k=number(action.mu_k,-Number.MAX_VALUE,Number.MAX_VALUE,'mu_k');
 const checks={mu_s:Math.abs(mu_s-contact.mu_s)<=ANSWER_TOLERANCE.mu_s,mu_k:Math.abs(mu_k-contact.mu_k)<=ANSWER_TOLERANCE.mu_k};
 const correct=checks.mu_s&&checks.mu_k;
 state.result={correct,submitted:{mu_s,mu_k},checks};state.phase=correct?'success':'failed';
 return structuredClone(state.result);
}
export const rounded=(x,q,places=4)=>Number(quantize(x,q).toFixed(places));

// A clocked ADC/encoder, not an analytic curve or a fitted result. Cursor and
// peak hold refer ONLY to acquired, quantized samples. CLEAR never moves a body.
export function acquisition(state,sample) {
 Object.assign(state,{samples:[],recording:false,recordStatus:'READY',recordStart:0,nextSample:0,cursorIndex:0,cursorFollow:true});
 function clear() {state.samples=[];state.recording=false;state.recordStatus='READY';state.cursorIndex=0;state.cursorFollow=true;}
 function capture() {
  const index=state.samples.length,r={t:rounded(index*H.sampleDt,H.sampleDt,3),...sample()};
  state.samples.push(r);
  const width=Math.round(H.falling.speedWindow/H.sampleDt);
  if(index>=width) {
   const old=state.samples[index-width];
   r.speedTime=rounded(r.t-H.falling.speedWindow/2,.0001,4);
   r.speedMmS=rounded(state.design==='horizontal-force'?(r.xMm-old.xMm)/H.falling.speedWindow:
    (r.counts-old.counts)*2*Math.PI*H.falling.radiusMm/H.falling.countsPerRev/H.falling.speedWindow,.1,1);
  } else {r.speedTime=null;r.speedMmS=null;}
  if(state.cursorFollow)state.cursorIndex=index;
  state.nextSample=state.recordStart+(index+1)*H.sampleDt;
  if(index>=Math.round(H.bufferSeconds/H.sampleDt)){state.recording=false;state.recordStatus='FULL';}
 }
 function toggle() {
  if(state.recording){state.recording=false;state.recordStatus='HOLD';return;}
  clear();state.recording=true;state.recordStatus='REC';state.recordStart=state.t;
  state.encoderZero=state.pulleyRad??0;capture();
 }
 function cursor(turns) {
  state.cursorFollow=false;
  state.cursorIndex=clamp(Math.round(state.cursorIndex+turns*.1/H.sampleDt),0,Math.max(0,state.samples.length-1));
 }
 function advance(seconds,physics) {
  const end=state.t+seconds;
  while(state.t<end-1e-11) {
   const target=state.recording?Math.min(end,state.nextSample):end;
   const dt=Math.max(0,target-state.t);
   physics(dt);state.t=target;
   if(state.recording&&state.t>=state.nextSample-1e-10)capture();
  }
 }
 function display() {
  const peak=state.design==='horizontal-force'&&state.samples.length?
   state.samples.reduce((p,r)=>r.forceN>p.forceN?r:p):null;
  return {recordStatus:state.recordStatus,recordedSeconds:state.samples.at(-1)?.t??0,
   samples:state.samples.length,sampleDt:H.sampleDt,cursor:structuredClone(state.samples[state.cursorIndex]??null),
   peakN:peak?.forceN??null,peakTime:peak?.t??null};
 }
 return {clear,toggle,cursor,advance,display};
}
