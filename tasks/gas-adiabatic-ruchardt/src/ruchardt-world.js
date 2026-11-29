import {common,keys,number} from '../shared/validate.js';
import {RG,MARKS} from './ruchardt-geometry.js';
import {createRuchardtModel,createSignalModel} from './ruchardt-physics.js';

export function createRuchardtWorld(config) {
 const seed=common(config,'gas-adiabatic');
 const instrument=keys(config.instrument??{},['variant','hardening'],'instrument');
 if(instrument.variant!=='ruchardt')throw Error('Invalid variant');
 if(instrument.hardening!==undefined&&typeof instrument.hardening!=='boolean')throw Error('Invalid hardening');
 const initial=keys(config.initial??{},['displacementMm','held','cycles','ambientKPa'],'initial');
 let a=seed>>>0;
 function random(){
  a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);
  t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296;
 }
 const gamma=1.27+.38*random(),damping=2.1+.5*random(),quadraticDrag=55+30*random();
 const thermalS=.18+.18*random();
 const ambientKPa=number(initial.ambientKPa??Number((100+3*random()).toFixed(2)),80,110,'ambientKPa');
 const displacementMm=number(initial.displacementMm??0,RG.launcher.min,RG.launcher.max,'displacementMm');
 const held=initial.held??true;if(typeof held!=='boolean')throw Error('Invalid held');
 if(initial.cycles!==undefined)number(initial.cycles,5,20,'cycles');
 const controls={source:0,headMm:0,distanceMm:135,pitchDeg:12,ambientKPa,syncS:0};
 let model=createRuchardtModel({gamma,damping,quadraticDrag,thermalS,ambientKPa,displacementMm,held});
 const signals=createSignalModel({opticalOffset:-.18+.36*random(),opticalGain:.13+.025*random(),
  pressureOffset:-.15+.3*random(),pressureGain:.0048+.0012*random(),pickup:.012+.014*random(),
  clockFactor:.92+.16*random(),responseS:.009+.011*random(),noiseSeed:seed+123},controls);
 signals.initialize(model.sample());
 let destroyed=false,selected=null,livePair=signals.read(model.sample()),buffer=[],startS=0,nextS=0;
 let recordDivS=.2,recordSource=0;
 const timebases=[.025,.05,.1,.2];
 const budget=config.execution?.actionBudget??Infinity;
 const state={phase:'active',action_index:0,clicks:[],result:null,variant:'ruchardt',
  hardening:instrument.hardening??false,t:0,ambientKPa,ballMm:0,carriageMm:0,held,catchArmed:false,
  extraOpen:true,source:0,headMm:0,distanceMm:135,pitchDeg:12,timebaseDial:3,
  cursorIndex:0,recordMode:'LIVE',screen:{},selected:null};
 function active(){
  if(destroyed)throw Error('World destroyed');
  if(state.phase!=='active')throw Error('Session ended');
  if(state.action_index>budget){state.phase='failed';state.result={success:false,reason:'Action budget exceeded'};return false;}
  return true;
 }
 function sync(){
  const s=model.sample();
  Object.assign(state,{t:s.timeS,ballMm:s.displacementMm,carriageMm:s.carriageMm,
   held:s.held,catchArmed:s.catchArmed,extraOpen:s.extraOpen,...controls});
  const live=state.recordMode==='LIVE',raw=live?null:buffer[state.cursorIndex];
  state.screen={mode:state.recordMode,source:['GAS','ZERO','HEAD','5 Hz'][live?controls.source:recordSource],
   timePerDivS:live?timebases[Math.round(state.timebaseDial)]:recordDivS,index:state.cursorIndex,
   timeS:raw?Number(raw.timeS.toFixed(4)):0,
   u1V:live?livePair[0]:raw?.u1V??null,u2V:live?livePair[1]:raw?.u2V??null,
   valid:live||!!raw};
 }
 function refresh(){signals.inputChanged(model.sample());livePair=signals.read(model.sample());sync();}
 function turn(id,turns){
  if(!active())return;number(turns,-1000,1000,'turns');
  if(id==='displace')model.setCarriage(state.carriageMm+RG.launcher.pitch*turns);
  if(id==='source')controls.source=Math.max(0,Math.min(3,Math.round(controls.source+turns)));
  if(id==='head')controls.headMm=Math.max(RG.head.min,Math.min(RG.head.max,controls.headMm+turns));
  if(id==='timebase')state.timebaseDial=Math.max(0,Math.min(3,state.timebaseDial+turns));
  if(id==='cursor')state.cursorIndex=Math.max(0,Math.min(RG.recorder.capacity-1,Math.round(state.cursorIndex+turns)));
  refresh();
 }
 function press(id){
  if(!active())return;
  if(id==='latch')model.latch();
  if(id==='plenum')model.setExtraOpen(!state.extraOpen);
  if(id==='sync')controls.syncS=model.sample().timeS;
  if(id==='arm'){
   if(state.recordMode==='RECORD')state.recordMode='HOLD';
   else{
    buffer=[];state.cursorIndex=0;state.recordMode='RECORD';startS=model.sample().timeS;nextS=startS;
    recordDivS=timebases[Math.round(state.timebaseDial)];recordSource=controls.source;
    const pair=signals.read(model.sample());buffer.push({timeS:0,u1V:pair[0],u2V:pair[1]});
    nextS+=recordDivS/RG.recorder.samplesPerDiv*signals.clockFactor;
   }
  }
  if(id==='live')state.recordMode='LIVE';
  refresh();
 }
 function advance(seconds){
  if(!active())return;number(seconds,0,60,'seconds');
  const end=model.sample().timeS+seconds;
  const period=recordDivS/RG.recorder.samplesPerDiv;
  while(model.sample().timeS<end-1e-12){
   const until=state.recordMode==='RECORD'?Math.min(end,nextS):end;
   const dt=Math.max(0,until-model.sample().timeS);
   if(dt)model.advance(dt,signals.advance);
   if(state.recordMode==='RECORD'&&model.sample().timeS>=nextS-1e-12){
    const pair=signals.read(model.sample());
    buffer.push({timeS:buffer.length*period,u1V:pair[0],u2V:pair[1]});
    nextS=startS+buffer.length*period*signals.clockFactor;
    if(buffer.length===RG.recorder.capacity)state.recordMode='HOLD';
   }
  }
  refresh();
 }
 function pick(id){if(!active())return;selected=id==='optics'?'optics':null;state.selected=selected;}
 function move(delta){
  if(!active())return;
  if(selected==='optics')controls.distanceMm=Math.max(RG.optics.minDistance,
   Math.min(RG.optics.maxDistance,controls.distanceMm-delta[1]));
  refresh();
 }
 function rotate(action){
  if(!active())return;
  if(selected==='optics')controls.pitchDeg=Math.max(RG.optics.minPitch,
   Math.min(RG.optics.maxPitch,controls.pitchDeg+action.pitch));
  refresh();
 }
 function release(){selected=null;state.selected=null;}
 function read(){
  if(destroyed)throw Error('World destroyed');
  return {...MARKS,...structuredClone(state.screen),ambientKPa:Number(ambientKPa.toFixed(2)),
   carriageMm:Number(state.carriageMm.toFixed(1)),ballMm:Number(state.ballMm.toFixed(1)),
   held:state.held,catchArmed:state.catchArmed,extraOpen:state.extraOpen,
   headMm:Number(controls.headMm.toFixed(1)),waterC:20.0,sourceIndex:controls.source};
 }
 function plotTrace(c,left,top,width,height) {
  if(state.recordMode==='LIVE')return;
  c.save();c.beginPath();c.rect(left,top,width,height);c.clip();
  for(const [channel,color] of [['u1V','#c3d459'],['u2V','#6cdae0']]){
   c.strokeStyle=color;c.lineWidth=2;c.beginPath();
   buffer.forEach((p,i)=>{
    const px=left+p.timeS/(recordDivS*RG.recorder.divisions)*width;
    const py=top+height*(1-(p[channel]+6.5536)/13.1072);
    if(i===0)c.moveTo(px,py);else c.lineTo(px,py);
   });c.stroke();
  }
  c.restore();
 }
 function answer(action){
  if(!active())return;keys(action,['action','gamma'],'answer');
  if(action.action!==undefined&&action.action!=='answer')throw Error('Invalid answer');
  const value=number(action.gamma,1,2,'gamma'),success=Math.abs(value-gamma)<=.03;
  state.phase=success?'success':'failed';state.result={success,answer:{gamma:value}};
  return structuredClone(state.result);
 }
 function destroy(){destroyed=true;model=null;buffer=[];}
 sync();
 return {state,turn,press,advance,pick,move,rotate,release,read,answer,destroy,plotTrace};
}
