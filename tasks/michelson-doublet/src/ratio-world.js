import {common,keys,number} from '../shared/validate.js';
import {random} from '../optics/physics.js';
import {G} from './ratio-geometry.js';
import {clamp,photovoltage,fieldGrid,moveStage,sampleElectronics,mechanicalAudit} from './ratio-physics.js';

export function createRatioWorld(config) {
 const seed=common(config,'michelson'),rng=random(seed);
 const ins=keys(config.instrument??{},['design'],'instrument');
 if(ins.design!==G.design)throw Error('Invalid ratio apparatus');
 const init=keys(config.initial??{},['wavelength','position','speed','backlash','motorGain','tilts'],'initial');
 // Specimen properties stay closure-private. Neither the policy nor a control
 // receives the wavelength, motor calibration, or a displacement readback.
 const device=Object.freeze({
  wavelengthNm:number(init.wavelength??(550+150*rng()),480,750,'wavelength'),
  motorGain:number(init.motorGain??(.011+.004*rng()),.006,.024,'motorGain'),
  backlash:number(init.backlash??(.004+.004*rng()),0,.02,'backlash'),
  referencePower:800,unknownPower:880+240*rng(),
 });
 const arms={moving:{tiltU:.00013,tiltV:.000025,open:true},fixed:{tiltU:0,tiltV:0,open:true}};
 for(const [id,values] of Object.entries(keys(init.tilts??{},['moving','fixed'],'tilts'))) {
  keys(values,['u','v'],'tilt');
  for(const [axis,value] of Object.entries(values))arms[id][axis==='u'?'tiltU':'tiltV']=number(value,-G.tiltLimit,G.tiltLimit,'tilt');
 }
 const q=number(init.position??0,-G.travel,G.travel,'position');
 const state={task:'michelson',seed,instrument:{design:G.design},phase:'active',result:null,
  action_index:0,clicks:[],evidence:[],time:0,q,drive:q,velocity:0,
  speed:number(init.speed??60,0,100,'speed'),running:false,direction:1,limit:0,
  sources:{R:true,X:true},arms,gate:false,gateElapsed:0,
  detectors:{R:{count:0,overflow:false},X:{count:0,overflow:false}},
  history:[],adcTicks:0,maxPenetration:0,
 };
 for(const channel of ['R','X']) {
  const voltage=photovoltage(state,device,channel);
  Object.assign(state.detectors[channel],{voltage,baseline:voltage,ac:0,armed:false});
 }
 let destroyed=false;
 function active(){if(destroyed)throw Error('World destroyed');if(state.phase!=='active')throw Error('Session ended');}
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  if(id==='scan:speed')state.speed=clamp(state.speed+turns*G.speedPitch,0,100);
  else {
   const [arm,axis]=id?.split(':')??[];
   if(!arms[arm]||!['u','v'].includes(axis))return false;
   const key=axis==='u'?'tiltU':'tiltV';
   arms[arm][key]=clamp(arms[arm][key]+turns*G.tiltPitch,-G.tiltLimit,G.tiltLimit);
  }
  mechanicalAudit(state);return true;
 }
 function press(id) {
  active();
  if(id==='scan:run')state.running=!state.running;
  else if(id==='scan:direction')state.direction*=-1;
  else if(id==='counter:gate')state.gate=!state.gate;
  else if(id==='counter:reset') {
   for(const p of Object.values(state.detectors)){p.count=0;p.overflow=false;}
   state.gateElapsed=0;
  } else if(id==='source:R'||id==='source:X') {
   const c=id.slice(-1);state.sources[c]=!state.sources[c];
  } else if(id?.endsWith(':shutter')&&arms[id.split(':')[0]]) {
   const a=arms[id.split(':')[0]];a.open=!a.open;
  } else return false;
  return true;
 }
 function read() {
  if(destroyed)throw Error('World destroyed');
  const R=state.detectors.R,X=state.detectors.X;
  return {referenceNm:G.referenceNm,R:R.count,X:X.count,overflow:R.overflow||X.overflow,
   voltageR:Math.round(R.voltage*1000)/1000,voltageX:Math.round(X.voltage*1000)/1000,
   gate:state.gate,elapsed:Math.round(state.gateElapsed*100)/100,
   speed:Math.round(state.speed*10)/10,running:state.running,direction:state.direction,limit:state.limit,
   sources:{...state.sources},shutters:{moving:arms.moving.open,fixed:arms.fixed.open}};
 }
 function advance(seconds) {
  active();number(seconds,0,2,'seconds');
  const end=state.time+seconds;
  while(state.time<end-1e-12) {
   // ADC edges are on an absolute clock, independent of wait/video chunking.
   // An action may end between ticks; mechanics and analogue RCs still evolve.
   const nextTick=(state.adcTicks+1)*G.adcStep;
   const dt=Math.min(end-state.time,nextTick-state.time);
   const tick=state.time+dt>=nextTick-1e-12;
   moveStage(state,device,dt);sampleElectronics(state,device,dt,tick);
   state.time+=dt;if(state.gate)state.gateElapsed+=dt;
   if(tick)state.adcTicks++;
   mechanicalAudit(state);
   if(tick&&state.adcTicks%Math.round(G.historyStep/G.adcStep)===0) {
    state.history.push({t:state.time,R:state.detectors.R.ac,X:state.detectors.X.ac});
    if(state.history.length>G.historySeconds/G.historyStep)state.history.shift();
   }
  }
  state.time=end;
  state.evidence.push({step:state.action_index,time:state.time,...read()});
  if(state.evidence.length>2500)state.evidence.splice(0,500);
 }
 function answer(action) {
  active();keys(action,['action','lambda'],'answer');
  const value=number(action.lambda,Number.MIN_VALUE,1e6,'lambda');
  const error=Math.abs(value-device.wavelengthNm)/device.wavelengthNm;
  state.result={score:error<=.01?1:0,submitted:structuredClone(action),relativeError:error};
  state.phase=state.result.score===1?'success':'failure';
  return structuredClone(state.result);
 }
 read.image=(channel,count=160,width=16)=>fieldGrid(state,device,channel,count,width);
 read.audit=()=>mechanicalAudit(state);
 mechanicalAudit(state);
 return {state,read,turn,press,advance,answer,audit:read.audit,destroy(){destroyed=true;}};
}
