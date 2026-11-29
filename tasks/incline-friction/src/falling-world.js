import {number} from '../shared/validate.js';
import {clamp} from './physics.js';
import {H} from './traction-geometry.js';
import {setup,submitAnswer,rounded,acquisition} from './traction-common.js';
import {advanceFalling} from './falling-physics.js';

export function createFallingWorld(config) {
 const {initial,sMm,specimen,contact}=setup(config,'falling-weight',['hangerMassG']);
 const f=H.falling;
 const mass=initial.hangerMassG===undefined?100:number(initial.hangerMassG,f.massMinG,f.massMaxG,'initial.hangerMassG');
 if(mass%f.massStepG!==0)throw Error('Hanger masses have 1 g increments');
 const state={phase:'active',action_index:0,clicks:[],result:null,design:'falling-weight',
  variant:'bench',specimen,angleDeg:0,sMm,vMmS:0,held:false,t:0,
  hangerMassG:mass,hangerMm:Math.min(sMm,f.floorS),hangerVMmS:0,taut:sMm<f.floorS,
  pulleyRad:0,pulleyWRadS:0,encoderZero:0,maxPenetration:0,maxTractionRatio:1};
 let destroyed=false;
 const active=()=>{if(destroyed||state.phase!=='active')throw Error('Session ended');};
 const condition=()=>state.taut?(state.held?'CLAMP':'TAUT'):'FLOOR / SLACK';
 const record=acquisition(state,()=>({xMm:rounded(state.sMm,H.encoderMm,1),
  counts:Math.round((state.pulleyRad-state.encoderZero)/(2*Math.PI)*f.countsPerRev),
  contact:condition()}));
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  if(id==='cursor'){record.cursor(turns);return true;}
  if(id==='mass') {
   if(!state.held)return false;
   state.hangerMassG=rounded(clamp(state.hangerMassG+turns*f.massPitchG,f.massMinG,f.massMaxG),f.massStepG,0);
   return true;
  }
  return false;
 }
 function press(id) {
  active();
  if(id==='clear'){record.clear();return true;}
  if(id==='record'){record.toggle();return true;}
  return false;
 }
 function pick(id) {
  active();if(id!=='block')return false;
  state.held=true;state.vMmS=0;state.hangerVMmS=0;if(state.taut)state.pulleyWRadS=0;return true;
 }
 function move(delta) {
  active();if(!state.held)return false;
  if(!Array.isArray(delta)||delta.length!==3)throw Error('Invalid displacement');
  delta.forEach(v=>number(v,-500,500,'displacement'));
  const old=state.hangerMm;state.sMm=clamp(state.sMm+delta[0],H.min,H.max);
  state.hangerMm=Math.min(state.sMm,f.floorS);
  state.pulleyRad+=(state.hangerMm-old)/f.radiusMm;
  state.taut=state.sMm<f.floorS;
  if(state.taut)state.pulleyWRadS=0;
  return true;
 }
 function release(){active();state.held=false;return true;}
 function advance(seconds){active();number(seconds,0,120,'seconds');record.advance(seconds,dt=>advanceFalling(state,contact,dt));}
 function read() {
  if(destroyed)throw Error('World destroyed');
  return {angleDeg:0,specimen,massG:H.massKg*1000,hangerMassG:state.hangerMassG,
   rulerMm:rounded(state.sMm,H.encoderMm,1),dropMm:rounded(state.hangerMm-H.min,.1,1),
   stringStatus:condition(),held:state.held,g:H.g,
   radiusMm:f.radiusMm,inertiaKgM2:f.inertiaKgM2,inertiaUncertaintyKgM2:1e-7,
   bearingTorqueNm:f.bearingNm,bearingBoundNm:f.bearingBoundNm,
   ropeMassBoundG:.2,countsPerRev:f.countsPerRev,speedWindow:f.speedWindow,
   ...record.display()};
 }
 function answer(a){active();return submitAnswer(state,contact,a);}
 return {state,turn,press,pick,move,release,advance,read,answer,destroy(){destroyed=true;}};
}
