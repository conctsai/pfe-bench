import {common,keys,number} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp,quantize,voltageAt,digitize,effectiveFinesse,fsrNm} from './physics.js';

export function createWorld(config){
 const seed=common(config,'fabry-perot-finesse');
 const instrument=keys(config.instrument===undefined?{}:config.instrument,['variant'],'instrument');
 const variant=instrument.variant===undefined?(seed%2?'bench':'module'):instrument.variant;
 if(!['bench','module'].includes(variant))throw Error('Invalid variant');
 const initial=config.initial===undefined?{}:config.initial;
 keys(initial,['scanNm','tiltX','tiltY','pupil','cursorNm','shutterOpen'],'initial');
 const setting=(name,range,fallback)=>quantize(initial[name]===undefined?fallback:number(initial[name],range.min,range.max,'initial.'+name),range.quantum);
 const shutterOpen=initial.shutterOpen===undefined?false:initial.shutterOpen;
 if(typeof shutterOpen!=='boolean')throw Error('Invalid initial.shutterOpen');
 let rng=seed>>>0;
 function random(){
  rng=(rng+0x6d2b79f5)>>>0;let a=rng;
  a=Math.imul(a^(a>>>15),a|1);a^=a+Math.imul(a^(a>>>7),a|61);
  return ((a^(a>>>14))>>>0)/4294967296;
 }
 // Coating, microscopic gap and assembly tilt are private seeded unknowns.
 const device=Object.freeze({R:.86+.045*random(),phaseNm:fsrNm()*random(),
  tiltX:(random()<.5?-1:1)*(4+6*random()),tiltY:(random()<.5?-1:1)*(4+6*random()),
  darkV:.025+.025*random(),gainV:2.5+.9*random()});
 const state={phase:'active',action_index:0,clicks:[],result:null,variant,t:0,
  scanNm:setting('scanNm',G.scan,0),tiltX:setting('tiltX',G.tilt,0),tiltY:setting('tiltY',G.tilt,0),
  pupil:setting('pupil',G.pupil,G.pupil.standard),cursorNm:setting('cursorNm',G.cursor,200),shutterOpen,
  scanRunning:false,sweepElapsed:0,trace:[],traceStatus:'empty',meterV:0,winding:{}};
 const settings=()=>({tiltX:state.tiltX,tiltY:state.tiltY,pupil:state.pupil,shutterOpen:state.shutterOpen});
 state.meterV=voltageAt(state.scanNm,settings(),device);
 let captured=null,destroyed=false;
 const controls={scan:['scanNm',G.scan],tiltX:['tiltX',G.tilt],tiltY:['tiltY',G.tilt],pupil:['pupil',G.pupil],cursor:['cursorNm',G.cursor]};
 function wind(){
  for(const [id,[field,range]] of Object.entries(controls))state.winding[id]=state[field]/range.pitch;
  // Actual mechanical pose for rendering, not a meter reading or policy input.
  state.mechanics={gapMm:G.gapMm+(device.phaseNm+state.scanNm)*1e-6,
   tiltXRad:(state.tiltX+device.tiltX)*1e-6,tiltYRad:(state.tiltY+device.tiltY)*1e-6};
 }
 wind();
 function alive(){if(destroyed)throw Error('World destroyed');}
 function active(){alive();if(state.phase!=='active')throw Error('Session ended');}
 function invalidate(){
  state.scanRunning=false;
  if(state.trace.length)state.traceStatus='stale';
 }
 function turn(id,turns){
  active();number(turns,-20,20,'turns');
  if(!controls[id])return false;
  const [field,range]=controls[id];
  const next=quantize(clamp(state[field]+turns*range.pitch,range.min,range.max),range.quantum);
  if(next===state[field])return true;
  if(id!=='cursor'&&(id!=='scan'||state.scanRunning))invalidate();
  state[field]=next;wind();return true;
 }
 function press(id){
  active();
  if(id==='shutter'){invalidate();state.shutterOpen=!state.shutterOpen;}
  else if(id==='clear'){state.trace=[];state.traceStatus='empty';state.scanRunning=false;captured=null;}
  else if(id==='sweep'){
   if(state.scanRunning){invalidate();return true;}
   // A physical 0–900 nm ramp; this button records raw ADC samples, not a result.
   captured=settings();state.scanNm=0;state.sweepElapsed=0;state.scanRunning=true;
   state.trace=[];state.traceStatus='recording';wind();
  }else return false;
  return true;
 }
 function advance(seconds){
  active();number(seconds,0,120,'seconds');
  let remain=seconds;
  if(state.scanRunning){
   const duration=G.scan.preRollS+(G.scan.max-G.scan.min)/G.scan.speed;
   const before=state.sweepElapsed,dt=Math.min(remain,duration-before);
   state.sweepElapsed+=dt;remain-=dt;
   // Return to zero, then give the receiver 12.5 time constants before sampling.
   const hold=Math.min(state.sweepElapsed,G.scan.preRollS)-Math.min(before,G.scan.preRollS);
   if(hold>0){
    const v0=voltageAt(0,captured,device);
    state.meterV=v0+(state.meterV-v0)*Math.exp(-hold/G.detector.tauS);
   }
   const x=clamp((state.sweepElapsed-G.scan.preRollS)*G.scan.speed,0,G.scan.max);
   if(state.sweepElapsed>=G.scan.preRollS){
    for(let i=state.trace.length;i<=Math.floor((x+1e-8)/G.sampleNm);i++)
     state.trace.push(digitize(voltageAt(i*G.sampleNm,captured,device,true,true)));
    state.meterV=voltageAt(x,captured,device,true,true);
   }
   state.scanNm=quantize(x,G.scan.quantum);
   if(state.sweepElapsed>=duration-1e-9){state.scanRunning=false;state.traceStatus='ready';}
   wind();
  }
  if(remain>0){
   const v=voltageAt(state.scanNm,settings(),device);
   state.meterV=v+(state.meterV-v)*Math.exp(-remain/G.detector.tauS);
  }
  state.t+=seconds;
 }
 function read(){
  alive();
  const q=state.cursorNm/G.sampleNm,i=Math.floor(q),f=q-i;
  const a=state.trace[i],b=state.trace[Math.min(i+1,state.trace.length-1)];
  const cursorV=a===undefined?null:digitize(a*(1-f)+b*f);
  // This is exactly the scope's quantized raster/ADC record and front-panel digits.
  return {scanNm:state.scanNm,tiltX:state.tiltX,tiltY:state.tiltY,pupil:state.pupil,
   shutterOpen:state.shutterOpen,liveV:digitize(state.meterV),running:state.scanRunning,
   record:{status:state.traceStatus,startNm:0,stepNm:G.sampleNm,
    rows:state.trace.map(v=>Math.round((G.scope.maxV-v)*G.scope.plotH/G.scope.maxV))},
   cursor:{xNm:state.cursorNm,volts:cursorV}};
 }
 function answer(action){
  active();keys(action,['action','finesse'],'answer');
  if(action.action!=='answer')throw Error('Invalid answer action');
  const finesse=number(action.finesse,-Number.MAX_VALUE,Number.MAX_VALUE,'finesse');
  const record=state.traceStatus==='ready'&&!!captured?.shutterOpen&&state.shutterOpen&&!state.scanRunning;
  const target=record?effectiveFinesse(captured,device):NaN;
  const good=record&&Number.isFinite(target)&&Math.abs(finesse-target)<=Math.max(G.toleranceAbsolute,G.toleranceRelative*target);
  const correct=record&&good;
  state.result={correct,submitted:{finesse},checks:{finesse:good,record}};
  state.phase=correct?'success':'failed';return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
