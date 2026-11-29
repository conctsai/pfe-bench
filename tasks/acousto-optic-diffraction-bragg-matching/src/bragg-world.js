import {common,keys,number} from '../shared/validate.js';
import {B,slewAngle} from './bragg-geometry.js';
import {clamp,quantize} from './physics.js';
import {braggField,collectedPower,diodeDisplay} from './bragg-physics.js';

export function createBraggWorld(config) {
 const seed=common(config,'acousto-optic-diffraction');
 const instrument=keys(config.instrument??{},['design'],'instrument');
 if(instrument.design!==B.design)throw Error('Invalid instrument.design');
 let r=seed>>>0;
 function random(){r=(r+0x6d2b79f5)>>>0;let x=r;x=Math.imul(x^(x>>>15),x|1);
  x^=x+Math.imul(x^(x>>>7),x|61);return ((x^(x>>>14))>>>0)/4294967296;}
 // Neither acoustic speed nor the mounting offset is in the controller state.
 const specimen=Object.freeze({speed:3300+1400*random(),mountZeroDeg:(2*random()-1)*.065});
 const initial=keys(config.initial??{},['frequencyMHz','powerW','angleDeg','laser','rf'],'initial');
 function setting(key,value,spec){return quantize(initial[key]===undefined?value:
  number(initial[key],spec.min,spec.max,'initial.'+key),spec.resolution);}
 function flag(key){if(initial[key]!==undefined&&typeof initial[key]!=='boolean')throw Error('Invalid initial.'+key);return initial[key]??false;}
 const frequencyMHz=setting('frequencyMHz',78+23*random(),B.frequency);
 const powerW=setting('powerW',.3+.3*random(),B.amplitude),angleDeg=setting('angleDeg',0,B.angle);
 const laser=flag('laser'),rf=flag('rf');
 const state={design:B.design,variant:B.design,phase:'active',action_index:0,clicks:[],result:null,t:0,
  frequencyMHz,powerW,laser,rf,angleSetDeg:angleDeg,angleDeg,envelopeW:rf?powerW:0,
  diodeMw:[0,0,0],buttonTravel:{laser:0,rf:0},
  winding:{frequency:(frequencyMHz-B.frequency.min)/B.frequency.pitch,
   amplitude:powerW/B.amplitude.pitch,angle:(angleDeg-B.angle.min)/B.angle.pitch}};
 let destroyed=false,cacheKey=null,cached=null;
 function alive(){if(destroyed)throw Error('World destroyed');}
 function active(){alive();if(state.phase!=='active')throw Error('Session ended');}
 function field(angle=state.angleDeg,power=state.envelopeW){
  return braggField({...specimen,frequencyMHz:state.frequencyMHz,angleDeg:angle,powerW:power,laser:state.laser});
 }
 state.diodeMw=collectedPower(field().orders);
 function turn(id,turns){
  active();number(turns,-20,20,'turns');
  const spec={frequency:B.frequency,amplitude:B.amplitude,angle:B.angle}[id];
  if(!spec)return false;
  const key={frequency:'frequencyMHz',amplitude:'powerW',angle:'angleSetDeg'}[id];
  state[key]=quantize(clamp(state[key]+turns*spec.pitch,spec.min,spec.max),spec.resolution);
  state.winding[id]=(state[key]-spec.min)/spec.pitch;return true;
 }
 function press(id){
  active();if(id!=='laser'&&id!=='rf')return false;
  state[id]=!state[id];state.buttonTravel[id]=B.button.travelMm;return true;
 }
 function advance(seconds){
  active();number(seconds,0,120,'seconds');
  const target=state.rf?state.powerW:0;
  // The time-dependent field drives a finite-bandwidth power meter. Midpoint
  // quadrature with <=20 ms intervals; stationary portions integrate exactly.
  let left=seconds;
  while(left>1e-10){
   const steady=Math.abs(state.angleDeg-state.angleSetDeg)<1e-9&&Math.abs(state.envelopeW-target)<1e-10;
   const dt=steady?left:Math.min(.02,left);
   const angle=slewAngle(state.angleDeg,state.angleSetDeg,dt/2);
   const power=target+(state.envelopeW-target)*Math.exp(-dt/(2*B.rfTauS));
   const signal=collectedPower(field(angle,power).orders),decay=Math.exp(-dt/B.detectorTauS);
   state.diodeMw=signal.map((p,i)=>{const slope=[.12,0,-.11][i];const stray=state.laser?.18+slope*angle:0;return p+stray+(state.diodeMw[i]-p-stray)*decay;});
   state.angleDeg=slewAngle(state.angleDeg,state.angleSetDeg,dt);
   state.envelopeW=target+(state.envelopeW-target)*Math.exp(-dt/B.rfTauS);
   if(Math.abs(state.envelopeW-target)<1e-12)state.envelopeW=target;
   left-=dt;
  }
  for(const id of Object.keys(state.buttonTravel)){
   const d=state.buttonTravel[id]*Math.exp(-seconds/B.button.returnTauS);
   state.buttonTravel[id]=d<1e-7?0:d;
  }
  state.t+=seconds;
 }
 function read(){
  alive();
  const key=[state.frequencyMHz,state.powerW,state.envelopeW,state.angleSetDeg,state.angleDeg,
   state.laser,state.rf,...state.diodeMw].join(':');
  if(key!==cacheKey){
   const f=field(),p=diodeDisplay(state.diodeMw);
   cached=Object.freeze({frequencyMHz:state.frequencyMHz,setPowerW:state.powerW,
    rfPowerW:quantize(state.envelopeW,.01),angleSetDeg:state.angleSetDeg,
    encoderDeg:quantize(state.angleDeg,B.angle.resolution),
    leftMw:p[0],zeroMw:p[1],rightMw:p[2],laser:state.laser,rf:state.rf,
    status:Math.abs(state.angleDeg-state.angleSetDeg)>.0001?'SLEW':!state.laser?'SHUTTER':!state.rf?'RF OFF':'READY',
    wavelengthNm:B.wavelengthNm,index:B.index,interactionMm:B.interactionMm,
    // Scene data is geometry, not a readout. Policy explicitly whitelists only
    // the engraved calibration and quantized LCD fields above.
    scene:Object.freeze({entry:f.entry,middle:f.middle,orders:f.orders,
     crystalYawDeg:state.angleDeg-specimen.mountZeroDeg})});
   cacheKey=key;
  }
  return cached;
 }
 function answer(a){
  active();keys(a,['action','speed'],'answer');if(a.action!=='answer')throw Error('Invalid answer action');
  const speed=number(a.speed,-Number.MAX_VALUE,Number.MAX_VALUE,'speed');
  const ok=Math.abs(speed-specimen.speed)<=B.toleranceRelative*specimen.speed;
  state.result={correct:ok,submitted:{speed},checks:{speed:ok}};state.phase=ok?'success':'failed';
  return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
