import {clamp} from './physics.js';

export function createRippleScope(state,stream) {
 let trace=null,triggerAt=Infinity,nextSample=Infinity,index=0;
 const dt=()=>state.scopeSpanMs/400000;
 const quantum=()=>state.scopeGainV/50;
 const quantize=value=>Math.round(value/quantum())*quantum();
 function arm() {
  trace=null;index=0;state.scopeStatus='ARMED';
  triggerAt=stream.nextTrigger(state.scopeTriggerV);
  nextSample=triggerAt;
 }
 function sample(now) {
  if(nextSample>now+1e-8)return;
  trace??=[];
  trace.push(stream.scopeVoltage());index++;
  if(index===401){nextSample=Infinity;state.scopeStatus='HOLD';}
  else {nextSample=triggerAt+index*dt();state.scopeStatus='SWEEP';}
 }
 function turn(id,turns) {
  if(['ARMED','SWEEP'].includes(state.scopeStatus))return false;
  if(id==='scopeSpan')state.scopeSpanMs=clamp(Math.round(state.scopeSpanMs+turns*10),5,80);
  else if(id==='scopeGain')state.scopeGainV=clamp(Math.round((state.scopeGainV+turns*.025)/.025)*.025,.025,.1);
  else if(id==='scopeTrigger')state.scopeTriggerV=clamp(Math.round((state.scopeTriggerV+turns*.1)*1000)/1000,-.25,.25);
  else if(id==='scopeCursor')state.scopeCursorMs=Math.round(clamp(state.scopeCursorMs+turns*10,0,state.scopeSpanMs)*10)/10;
  else return false;
  state.scopeCursorMs=Math.min(state.scopeCursorMs,state.scopeSpanMs);
  if(id==='scopeSpan'){trace=null;state.scopeStatus='READY';}
  return true;
 }
 function read() {
  const position=state.scopeCursorMs/state.scopeSpanMs*400;
  const i=Math.floor(position),fraction=position-i;
  const v=trace?.length===401?trace[i]+fraction*((trace[Math.min(400,i+1)]??trace[i])-trace[i]):null;
  const clipped=v!==null&&Math.abs(v)>state.scopeGainV*4;
  return {scopeStatus:state.scopeStatus,scopeSpanMs:state.scopeSpanMs,scopeGainV:state.scopeGainV,
   scopeTriggerV:state.scopeTriggerV,scopeCursorMs:state.scopeCursorMs,
   scopeCursorV:v===null||clipped?null:quantize(v),scopeClipped:clipped};
 }
 return {arm,sample,turn,read,nextSample:()=>nextSample,
  pixels:()=>trace?.map(v=>clamp(Math.round(v/quantum()),-200,200))??[],
  cancel(){nextSample=Infinity;trace=null;state.scopeStatus='READY';}};
}
