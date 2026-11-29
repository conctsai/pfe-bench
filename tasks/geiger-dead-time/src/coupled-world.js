import {common,keys,number,integer} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp,randomStream,quantizeTime} from './physics.js';
import {CERT,coupledStream} from './coupled-physics.js';
import {createRippleScope} from './ripple-scope.js';

export function createCoupledWorld(config) {
 const seed=common(config,'geiger-dead-time');
 keys(config.instrument??{},['variant','design'],'instrument');
 if(config.instrument?.design!=='activated-geometry'||!['bench','module'].includes(config.instrument.variant??'bench'))
  throw Error('Invalid coupled instrument');
 const initial=config.initial??{};
 keys(initial,['power','sourceA','sourceB','gateSeconds','distanceAmm','distanceBmm','voltageV','shutterAdeg','shutterBdeg','aimAdeg','aimBdeg'],'initial');
 const bool=(key,fallback)=>{
  if(initial[key]===undefined)return fallback;
  if(typeof initial[key]!=='boolean')throw Error('Invalid initial.'+key);
  return initial[key];
 };
 const numeric=(key,fallback,lo,hi)=>number(initial[key]??fallback,lo,hi,'initial.'+key);
 const random=randomStream(seed);
 const specimen={deadSeconds:(125+110*random())*1e-6,background:8+20*random(),
  a:1200+1100*random(),b:1400+1200*random()};
 const nuisance={clockScale:.92+.16*random(),supplyGain:.96+.08*random(),
  supplyOffset:-15+30*random(),monitorGain:.94+.12*random(),monitorOffset:-18+36*random(),
  referenceHz:CERT.referenceHz*(1+(-20+40*random())*1e-6),phase:random()*2*Math.PI,
  monitorCurvature:-.12+.24*random(),driverV:380+130*random(),ripplePhase:random()*2*Math.PI};
 specimen.voltageScale=.94+.12*random();
 nuisance.dividerGain=.88+.24*random();
 const state={hardened:true,variant:config.instrument?.variant??'bench',phase:'active',
  action_index:0,clicks:[],result:null,t:0,power:bool('power',true),running:false,
  count:0,elapsed:0,status:'READY',input:'GM',monitorMode:3,
  scopeStatus:'READY',scopeSpanMs:40,scopeGainV:.025,scopeTriggerV:.25,scopeCursorMs:0,
  gateSeconds:integer(initial.gateSeconds??60,10,1200,'initial.gateSeconds'),
  voltageV:numeric('voltageV',760,650,1150),
  distanceAmm:numeric('distanceAmm',85,25,120),distanceBmm:numeric('distanceBmm',95,25,120),
  shutterAdeg:numeric('shutterAdeg',bool('sourceA',false)?90:0,0,90),
  shutterBdeg:numeric('shutterBdeg',bool('sourceB',false)?90:0,0,90),
  aimAdeg:numeric('aimAdeg',0,-65,65),aimBdeg:numeric('aimBdeg',0,-65,65)};
 const initialTubeV=state.voltageV*nuisance.supplyGain+nuisance.supplyOffset-70*specimen.voltageScale;
 const stream=coupledStream(specimen,nuisance,randomStream((seed^0x8da6b343)>>>0),initialTubeV);
 stream.configure(state);
 const scope=createRippleScope(state,stream);
 let gateStart=0,destroyed=false;
 const lash={distanceA:0,distanceB:0};
 const alive=()=>{if(destroyed)throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active')throw Error('Session ended');};
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  if(id?.startsWith('scope'))return state.power?scope.turn(id,turns):false;
  if(state.running||!state.power)return false;
  if(id==='gate')state.gateSeconds=clamp(Math.round(state.gateSeconds+turns*60),10,1200);
  else if(id==='monitor')state.monitorMode=clamp(state.monitorMode+Math.round(turns),0,3);
  else if(id==='voltage')state.voltageV=clamp(Math.round(state.voltageV+100*turns),650,1150);
  else if(['distanceA','distanceB'].includes(id)) {
   const sign=Math.sign(turns),key=id+'mm';
   const lost=lash[id]&&lash[id]!==sign?.7:0;
   state[key]=Math.round(clamp(state[key]+sign*Math.max(0,Math.abs(turns)*20-lost),25,120)*10)/10;
   if(sign)lash[id]=sign;
  } else if(['shutterA','shutterB'].includes(id)) {
   state[id+'deg']=Math.round(clamp(state[id+'deg']+turns*45,0,90)*10)/10;
  } else if(['aimA','aimB'].includes(id)) {
   state[id+'deg']=Math.round(clamp(state[id+'deg']+turns*15,-65,65)*10)/10;
  } else return false;
  if(id!=='gate'&&id!=='monitor')stream.configure(state);
  return true;
 }
 function press(id) {
  active();
  if(id==='power') {
   state.power=!state.power;state.running=false;state.status=state.power?'READY':'ABORT';
   scope.cancel();
   stream.configure(state);return true;
  }
  if(!state.power)return false;
  if(id==='scopeCapture'){scope.arm(state.t);return true;}
  if(id==='scopeClear'){scope.cancel();return true;}
  if(id==='start') {
   if(state.running){state.running=false;state.status='HALT';}
   else {state.count=0;state.elapsed=0;gateStart=state.t;state.running=true;state.status='RUN';}
   return true;
  }
  if(state.running)return false;
  if(id==='input')state.input=state.input==='GM'?'REF':'GM';
  else if(id==='reset'){state.count=0;state.elapsed=0;state.status='READY';}
  else return false;
  return true;
 }
 function step(seconds) {
  const dt=state.running?Math.min(seconds,(state.gateSeconds-state.elapsed)/nuisance.clockScale):0;
  if(state.running) {
   const counts=stream.advance(dt);
   state.count+=state.input==='GM'?counts:
    Math.floor((state.t+dt)*nuisance.referenceHz)-Math.floor(state.t*nuisance.referenceHz);
   state.elapsed=Math.min(state.gateSeconds,(state.t+dt-gateStart)*nuisance.clockScale);
   if(state.elapsed>=state.gateSeconds-1e-7){state.elapsed=state.gateSeconds;state.running=false;state.status='DONE';}
  }
  stream.advance(seconds-dt);state.t+=seconds;
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');
  const end=state.t+seconds;
  while(scope.nextSample()<=end) {
   step(Math.max(0,scope.nextSample()-state.t));scope.sample(state.t);
  }
  step(Math.max(0,end-state.t));
 }
 function read() {
  alive();
  const mode=['ZERO','MID','REF','HV'][state.monitorMode];
  const ideal=mode==='ZERO'?0:mode==='MID'?.5:mode==='REF'?1:stream.monitor()*nuisance.dividerGain/1000;
  const noise=.000075*Math.sin(17*state.t+nuisance.phase);
  const monitorV=Math.round((nuisance.monitorGain*ideal+nuisance.monitorOffset/1000+
   nuisance.monitorCurvature*ideal*ideal+noise)*10000)/10000;
  return {hardened:true,power:state.power,running:state.running,status:state.status,input:state.input,
   gateSeconds:state.power?state.gateSeconds:null,count:state.power?state.count:null,
   time:state.power?quantizeTime(state.elapsed):null,clockS:state.power?quantizeTime(state.t*nuisance.clockScale):null,
   monitorMode:mode,monitorV:state.power?monitorV:null,voltageV:state.power?state.voltageV:null,
   distanceAmm:state.distanceAmm,distanceBmm:state.distanceBmm,
   shutterAdeg:state.shutterAdeg,shutterBdeg:state.shutterBdeg,
   certificate:{dividerRatio:Number((nuisance.dividerGain/1000).toFixed(9)),
    slopeV:Number((CERT.hvSlopeV*specimen.voltageScale).toFixed(3)),
    kneeV:Number((650*specimen.voltageScale).toFixed(3)),
    plateauV:Number((900*specimen.voltageScale).toFixed(3))},
   aimAdeg:state.aimAdeg,aimBdeg:state.aimBdeg,overflow:state.count>G.countMax,...scope.read()};
 }
 read.scopePixels=()=>scope.pixels();
 function answer(action) {
  active();keys(action,['action','deadTime'],'answer');
  if(action.action!=='answer')throw Error('Invalid answer action');
  const value=number(action.deadTime,-Number.MAX_VALUE,Number.MAX_VALUE,'deadTime');
  const truth=specimen.deadSeconds*1e6;
  const ok=Math.abs(value-truth)<=Math.max(G.toleranceUS,G.toleranceFraction*truth);
  state.result={correct:ok,submitted:{deadTime:value},checks:{deadTime:ok}};
  state.phase=ok?'success':'failed';return structuredClone(state.result);
 }
 return {state,read,turn,press,advance,answer,destroy(){destroyed=true;}};
}
