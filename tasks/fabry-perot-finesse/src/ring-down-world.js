import {common,keys,number} from '../shared/validate.js';
import {RD} from './ring-down-geometry.js';
import {clamp,quantize,adc,makeRingCavity,physicalLength,modeAt,fallingTriggerUs,airyFinesse} from './ring-down-physics.js';
import {evolveOptics} from './ring-down-evolution.js';

export function createRingDownWorld(config){
 const seed=common(config,'fabry-perot-finesse');
 const instrument=keys(config.instrument??{},['design'],'instrument');
 if(instrument.design!=='ring-down')throw Error('Invalid ring-down design');
 const initial=keys(config.initial===undefined?{}:config.initial,['tuneV','traverseMm','cursorUs','timebaseIndex','triggerV','driveOn'],'initial');
 const setting=(name,range,fallback)=>quantize(initial[name]===undefined?fallback:number(initial[name],range.min,range.max,'initial.'+name),range.quantum);
 const driveOn=initial.driveOn===undefined?false:initial.driveOn;
 if(typeof driveOn!=='boolean')throw Error('Invalid initial.driveOn');
 const device=makeRingCavity(seed);
 const state={design:'ring-down',variant:'ring-down',phase:'active',action_index:0,clicks:[],result:null,t:0,
  tuneV:setting('tuneV',RD.tune,0),traverseSetMm:setting('traverseMm',RD.traverse,0),
  cursorUs:setting('cursorUs',RD.cursor,.4),timebaseIndex:setting('timebaseIndex',RD.timebase,3),
  triggerV:setting('triggerV',RD.trigger,.5),driveOn,traceStatus:'empty',trace:[],gateTrace:[],winding:{}};
 state.piezoV=state.tuneV;state.traverseMm=state.traverseSetMm;
 const command=()=>state.driveOn?1:RD.switch.offAmplitude;
 const initialMode=modeAt(device,state.piezoV),e=command();
 state.optical={ar:initialMode.equilibrium[0]*e,ai:initialMode.equilibrium[1]*e,drive:e,gate:e*e,
  pd:device.darkV+device.gainV*e*e*(initialMode.equilibrium[0]**2+initialMode.equilibrium[1]**2)};
 let destroyed=false,capture=null,history=[];
 const controls={tune:['tuneV',RD.tune],traverse:['traverseSetMm',RD.traverse],cursor:['cursorUs',RD.cursor],timebase:['timebaseIndex',RD.timebase],trigger:['triggerV',RD.trigger]};
 function sync(){
  for(const [id,[field,range]] of Object.entries(controls))state.winding[id]=state[field]/range.pitch;
  state.mechanics={mirror1Mm:device.datumMm,mirror2Mm:device.datumMm+physicalLength(device,state.piezoV),
   piezoDisplacementMm:device.nmPerV*state.piezoV*1e-6,traverseMm:state.traverseMm};
 }
 function alive(){if(destroyed)throw Error('World destroyed');}
 function active(){alive();if(state.phase!=='active')throw Error('Session ended');}
 function turn(id,turns){
  active();number(turns,-20,20,'turns');if(!controls[id])return false;
  const [field,range]=controls[id];state[field]=quantize(clamp(state[field]+turns*range.pitch,range.min,range.max),range.quantum);
  sync();return true; // Stored acquisition is immutable; knobs do not rewrite it.
 }
 function press(id){
  active();
  if(id==='drive')state.driveOn=!state.driveOn;
  else if(id==='clear'){
   state.trace=[];state.gateTrace=[];state.traceStatus='empty';history=[];capture=null;
  }else if(id==='arm'){
   const timebaseUs=RD.timebase.values[state.timebaseIndex];
   capture={armAt:state.t,timebaseUs,dtUs:timebaseUs/100,thresholdV:state.triggerV,triggerAt:null};
   state.trace=[];state.gateTrace=[];state.traceStatus='armed';history=[];
  }else return false;
  return true;
 }
 function sample(value){state.trace.push(value===null?null:adc(value.pd));state.gateTrace.push(value===null?null:adc(value.gate));}
 const sampleAt=i=>capture.triggerAt+(-capture.timebaseUs+i*capture.dtUs)*1e-6;
 function fromSegment(segment,t){return evolveOptics(segment.initial,device,segment.piezoStart,segment.piezoTarget,segment.command,Math.max(0,t-segment.start));}
 function past(t){
  if(t<capture.armAt-1e-14)return null;
  for(let i=history.length-1;i>=0;i--){const h=history[i];if(t>=h.start-1e-14&&t<=h.end+1e-14)return fromSegment(h,t);}
  return null;
 }
 function beginAcquisition(){
  capture.triggerAt=state.t;state.traceStatus='recording';
  // The pre-trigger buffer contains only physical history since ARM.
  for(let i=0;i<=100;i++)sample(past(sampleAt(i)));
  history=[];
 }
 function integrateSegment(dt){
  const start=state.t,initial={...state.optical},cmd=command();
  const segment={start,end:start+dt,initial,command:cmd,piezoStart:state.piezoV,piezoTarget:state.tuneV};
  state.optical=fromSegment(segment,segment.end);
  state.piezoV=state.tuneV+(state.piezoV-state.tuneV)*Math.exp(-dt/RD.tune.tauS);
  if(Math.abs(state.piezoV-state.tuneV)<1e-12)state.piezoV=state.tuneV;
  state.traverseMm+=clamp(state.traverseSetMm-state.traverseMm,-RD.traverse.speedMmS*dt,RD.traverse.speedMmS*dt);
  state.t=segment.end;
  if(state.traceStatus==='armed'){
   history.push(segment);
   const cutoff=state.t-capture.timebaseUs*1e-6;
   while(history.length>1&&history[0].end<cutoff)history.shift();
  }else if(state.traceStatus==='recording'){
   while(state.trace.length<RD.samples&&sampleAt(state.trace.length)<=state.t+1e-14)
    sample(fromSegment(segment,sampleAt(state.trace.length)));
   if(state.trace.length===RD.samples)state.traceStatus='ready';
  }
 }
 function evolve(seconds){
  const end=state.t+seconds;
  // Each segment has unchanged public setpoints. Fast sampling evaluates the
  // coupled solution at acquisition time, independently of video frame rate.
  if(seconds>0)integrateSegment(seconds);
  state.t=end;
 }
 function advance(seconds){
  active();number(seconds,0,120,'seconds');
  let trigger=null;
  if(state.traceStatus==='armed')trigger=fallingTriggerUs(state.optical,command(),capture.thresholdV,seconds*1e6);
  if(trigger!==null){
   const before=trigger*1e-6;evolve(before);beginAcquisition();evolve(Math.max(0,seconds-before));
  }else evolve(seconds);
  sync();
 }
 function cursorVoltage(trace){
  if(!capture||capture.triggerAt===null)return null;
  const q=(state.cursorUs+capture.timebaseUs)/capture.dtUs;
  if(q<0||q>trace.length-1+1e-9)return null;
  const i=Math.min(trace.length-1,Math.floor(q)),j=Math.min(i+1,trace.length-1),f=q-i;
  if(trace[i]===null||trace[j]===null)return null;
  return adc(trace[i]*(1-f)+trace[j]*f);
 }
 function read(){
  alive();
  const marks=[{name:'M1',mm:state.mechanics.mirror1Mm},{name:'M2',mm:state.mechanics.mirror2Mm}];
  const near=marks.find(m=>Math.abs(m.mm-state.traverseMm)<=RD.ruler.reticleHalfMm);
  const toColumn=mm=>Math.round(mm/RD.ruler.spanMm*RD.ruler.width);
  const rows=trace=>trace.map(v=>v===null?null:Math.round((RD.scope.maxV-v)*RD.scope.plotH/RD.scope.maxV));
  return {tuneV:state.tuneV,driveOn:state.driveOn,settling:Math.abs(state.piezoV-state.tuneV)>.0003,
   liveV:adc(state.optical.pd),gateV:adc(state.optical.gate),
   traverseSetMm:state.traverseSetMm,encoderMm:quantize(state.traverseMm,RD.traverse.quantum),
   carriageMoving:Math.abs(state.traverseSetMm-state.traverseMm)>.001,
   lengthImage:{marks:marks.map(m=>({name:m.name,column:toColumn(m.mm)})),pointerColumn:toColumn(state.traverseMm),
    reticle:near?{name:near.name,offsetPixels:Math.round((near.mm-state.traverseMm)*RD.ruler.reticlePxPerMm)}:null},
   timebaseIndex:state.timebaseIndex,timebaseUs:RD.timebase.values[state.timebaseIndex],triggerV:state.triggerV,
   record:{status:state.traceStatus,timebaseUs:capture?.timebaseUs??RD.timebase.values[state.timebaseIndex],
    triggerV:capture?.thresholdV??state.triggerV,triggered:capture?.triggerAt!==null&&!!capture,
    startUs:-(capture?.timebaseUs??RD.timebase.values[state.timebaseIndex]),stepUs:capture?.dtUs??RD.timebase.values[state.timebaseIndex]/100,
    rows:rows(state.trace),gateRows:rows(state.gateTrace)},
   cursor:{tUs:state.cursorUs,volts:cursorVoltage(state.trace),gateVolts:cursorVoltage(state.gateTrace)}};
 }
 function answer(action){
  active();keys(action,['action','finesse'],'answer');if(action.action!=='answer')throw Error('Invalid answer action');
  const finesse=number(action.finesse,-Number.MAX_VALUE,Number.MAX_VALUE,'finesse');
  const record=state.traceStatus==='ready'&&capture?.triggerAt!==null&&state.trace.length===RD.samples;
  const target=airyFinesse(device.q);
  const good=!!record&&Math.abs(finesse-target)<=Math.max(RD.toleranceAbsolute,RD.toleranceRelative*target);
  state.result={correct:good,submitted:{finesse},checks:{finesse:good,record:!!record}};
  state.phase=good?'success':'failed';return structuredClone(state.result);
 }
 sync();
 return {state,read,turn,press,advance,answer,destroy(){destroyed=true;history=[];}};
}
