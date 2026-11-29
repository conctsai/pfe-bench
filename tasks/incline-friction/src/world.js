import {common,keys,number} from '../shared/validate.js';
import {G,layout,bounds,jackHeight,angleForJack,radians} from './geometry.js';
import {clamp,quantize,motion,newTimer,clearTimer,holdTimer,sense,timerReading} from './physics.js';
import {viscousMotion} from './viscous-motion.js';
export const ANSWER_TOLERANCE=Object.freeze({mu_s:.012,mu_k:.018});

export function createWorld(config) {
 const seed=common(config,'incline-friction'),instrument=config.instrument??{};
 keys(instrument,['variant'],'instrument');
 const variant=instrument.variant??(seed%2?'bench':'module');
 if(!['bench','module'].includes(variant))throw Error('Invalid variant');
 const initial=config.initial??{},travel=bounds(variant),L=layout(variant);
 keys(initial,['angleDeg','blockMm','velocityMmS','specimen','viscousRate','angleZero'],'initial');
 const angleDeg=initial.angleDeg===undefined?7.5:number(initial.angleDeg,0,40,'initial.angleDeg');
 const sMm=initial.blockMm===undefined?95:number(initial.blockMm,travel.min,travel.max,'initial.blockMm');
 const vMmS=initial.velocityMmS===undefined?0:number(initial.velocityMmS,-2500,2500,'initial.velocityMmS');
 const specimen=initial.specimen??(variant==='bench'?'A':'B');
 if(!['A','B'].includes(specimen))throw Error('Invalid initial.specimen');
 let rng=seed>>>0;
 const random=()=>{
  rng=(rng+0x6d2b79f5)>>>0;let x=rng;
  x=Math.imul(x^(x>>>15),x|1);x^=x+Math.imul(x^(x>>>7),x|61);
  return ((x^(x>>>14))>>>0)/4294967296;
 };
 // Two independently generated contact shoes per seed; never exposed as readings.
 const shoes={
  A:{mu_s:.34+.16*random(),mu_k:.18+.09*random()},
  B:{mu_s:.48+.17*random(),mu_k:.29+.12*random()}
 };
 // Fixture draws are independent of the original two contact-shoe draws.
 const material=(()=>{let z=(seed^0x926bad67)>>>0;return ()=>{z=(Math.imul(z,1664525)+1013904223)>>>0;return z/4294967296;};})();
 const viscousRate=number(initial.viscousRate??(.55+.6*material()),0,2,'viscousRate');
 const angleZero=number(initial.angleZero??(2.1+2*material()),-5,5,'angleZero');
 const contact=Object.freeze(shoes[specimen]);
 const timer=newTimer();let destroyed=false;
 const state={phase:'active',action_index:0,clicks:[],result:null,
  variant,specimen,angleDeg,angleZero,sMm,vMmS,held:false,t:0,
  screwHeightMm:jackHeight(variant,angleDeg),winding:{incline:0}};
 state.winding.incline=(state.screwHeightMm-jackHeight(variant,0))/G.screwPitch;
 const active=()=>{if(destroyed||state.phase!=='active')throw Error('Session ended');};
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');if(id!=='incline')return false;
  state.screwHeightMm=clamp(state.screwHeightMm+turns*G.screwPitch,
   jackHeight(variant,G.angleMin),jackHeight(variant,G.angleMax));
  state.angleDeg=angleForJack(variant,state.screwHeightMm);
  state.winding.incline=(state.screwHeightMm-jackHeight(variant,0))/G.screwPitch;
  return true;
 }
 function pick(id) {
  active();if(id!=='block')return false;
  state.held=true;state.vMmS=0;holdTimer(timer);return true;
 }
 function move(delta) {
  active();if(!state.held)return false;
  if(!Array.isArray(delta)||delta.length!==3)throw Error('Invalid displacement');
  delta.forEach(v=>number(v,-500,500,'displacement'));
  const a=radians(state.angleDeg);
  // Contact placement projects onto the supported lane; lateral and normal motion is constrained.
  state.sMm=clamp(state.sMm+delta[0]*Math.cos(a)-delta[2]*Math.sin(a),travel.min,travel.max);
  return true;
 }
 function release() {active();state.held=false;return true;}
 function press(id) {active();if(id!=='clear')return false;clearTimer(timer);return true;}
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');
  const next=viscousMotion(state,seconds,variant,contact,viscousRate);
  sense(timer,next.segments,variant,state.t);
  state.sMm=next.sMm;state.vMmS=next.vMmS;state.t+=seconds;
 }
 function read() {
  if(destroyed)throw Error('World destroyed');
  return {
   angleDeg:Number(quantize(state.angleDeg+angleZero,G.angleQuantum).toFixed(2)),
   // Observable centre index against the engraved 1 mm rail ruler, not exact simulation s.
   rulerMm:quantize(state.sMm,G.rulerQuantum),
   ...timerReading(timer),
   blocked:L.gates.map(g=>Math.abs(state.sMm-g)<=G.flagWidth/2),
   flagWidthMm:G.flagWidth,gateSeparationMm:L.gates[1]-L.gates[0],g:G.g,
   specimen:state.specimen
  };
 }
 function answer(action) {
  active();keys(action,['action','mu_s','mu_k'],'answer');
  if(action.action!==undefined&&action.action!=='answer')throw Error('Invalid answer action');
  const mu_s=number(action.mu_s,-Number.MAX_VALUE,Number.MAX_VALUE,'mu_s');
  const mu_k=number(action.mu_k,-Number.MAX_VALUE,Number.MAX_VALUE,'mu_k');
  const checks={mu_s:Math.abs(mu_s-contact.mu_s)<=ANSWER_TOLERANCE.mu_s,
   mu_k:Math.abs(mu_k-contact.mu_k)<=ANSWER_TOLERANCE.mu_k};
  const correct=checks.mu_s&&checks.mu_k;
  state.result={correct,submitted:{mu_s,mu_k},checks};state.phase=correct?'success':'failed';
  return structuredClone(state.result);
 }
 return {state,turn,pick,move,release,press,advance,read,answer,
  destroy(){destroyed=true;}};
}
