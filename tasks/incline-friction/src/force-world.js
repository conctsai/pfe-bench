import {number} from '../shared/validate.js';
import {clamp} from './physics.js';
import {H} from './traction-geometry.js';
import {setup,submitAnswer,rounded,acquisition} from './traction-common.js';
import {probeForceN,advanceForce} from './force-physics.js';

export function createForceWorld(config) {
 const {initial,sMm,specimen,contact}=setup(config,'horizontal-force',['speedMmS']);
 const f=H.force;
 const state={phase:'active',action_index:0,clicks:[],result:null,design:'horizontal-force',
  variant:'bench',specimen,angleDeg:0,sMm,vMmS:0,held:false,t:0,
  qMm:sMm+H.nose+f.restMm,uMmS:0,coupled:true,driveOn:false,driveStatus:'BRAKE',
  speedMmS:initial.speedMmS===undefined?60:number(initial.speedMmS,f.speedMin,f.speedMax,'initial.speedMmS'),
  maxPenetration:0};
 let destroyed=false;
 const active=()=>{if(destroyed||state.phase!=='active')throw Error('Session ended');};
 const record=acquisition(state,()=>({xMm:rounded(state.sMm,H.encoderMm,1),
  forceN:rounded(probeForceN(state),H.forceQuantum,3),normalN:rounded(H.massKg*H.g,.001,3),
  contact:state.sMm>=H.max-1e-7?'END STOP':state.held?'CLAMP':'FREE'}));
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  if(id==='speed'){state.speedMmS=rounded(clamp(state.speedMmS+turns*f.speedPitch,f.speedMin,f.speedMax),.1,1);return true;}
  if(id==='cursor'){record.cursor(turns);return true;}
  if(id==='carriage') {
   if(state.driveOn||Math.abs(state.uMmS)>1e-8)return false;
   const lo=state.coupled?Math.max(f.qMin,state.sMm+H.nose+f.minLengthMm):f.qMin;
   const hi=state.coupled?Math.min(f.qMax,state.sMm+H.nose+f.maxLengthMm):f.qMax;
   state.qMm=clamp(state.qMm+turns*f.jogPitch,lo,hi);return true;
  }
  return false;
 }
 function press(id) {
  active();
  if(id==='clear'){record.clear();return true;}
  if(id==='record'){record.toggle();return true;}
  if(id==='motor') {
   if(state.held||!state.coupled)return false;
   state.driveOn=!state.driveOn;state.driveStatus=state.driveOn?'RUN':'BRAKE';return true;
  }
  if(id==='hook') {
   if(state.driveOn||Math.abs(state.uMmS)>1e-8||Math.abs(state.vMmS)>1e-8)return false;
   const length=state.qMm-state.sMm-H.nose;
   if(!state.coupled&&(length<f.restMm-2||length>f.restMm+2))return false;
   state.coupled=!state.coupled;return true;
  }
  return false;
 }
 function pick(id) {
  active();if(id!=='block')return false;
  state.held=true;state.vMmS=0;state.driveOn=false;state.uMmS=0;state.driveStatus='CLAMP';return true;
 }
 function move(delta) {
  active();if(!state.held)return false;
  if(!Array.isArray(delta)||delta.length!==3)throw Error('Invalid displacement');
  delta.forEach(v=>number(v,-500,500,'displacement'));
  const lo=state.coupled?Math.max(H.min,state.qMm-H.nose-f.maxLengthMm):H.min;
  const hi=state.coupled?Math.min(H.max,state.qMm-H.nose-f.minLengthMm):H.max;
  state.sMm=clamp(state.sMm+delta[0],lo,hi);return true;
 }
 function release(){active();state.held=false;state.driveStatus='BRAKE';return true;}
 function advance(seconds){active();number(seconds,0,120,'seconds');record.advance(seconds,dt=>advanceForce(state,contact,dt));}
 function read() {
  if(destroyed)throw Error('World destroyed');
  return {angleDeg:0,specimen,massG:H.massKg*1000,normalN:rounded(H.massKg*H.g,.001,3),g:H.g,
   rulerMm:rounded(state.sMm,H.encoderMm,1),forceN:rounded(probeForceN(state),H.forceQuantum,3),
   carriageMm:rounded(state.qMm,.1,1),speedSettingMmS:state.speedMmS,
   driveStatus:state.driveStatus,hook:state.coupled?'ATTACHED':'OPEN',held:state.held,
   stiffnessNm:f.k,dampingNsM:f.c,forceResolutionN:H.forceQuantum,...record.display()};
 }
 function answer(a){active();return submitAnswer(state,contact,a);}
 return {state,turn,press,pick,move,release,advance,read,answer,destroy(){destroyed=true;}};
}
