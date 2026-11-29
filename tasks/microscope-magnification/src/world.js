import {common,keys,number} from '../shared/validate.js';
import {G} from './geometry.js';
import {lensMatrix,absoluteMagnification,markReadings,drivenPosition,
 driveWithPlay,fiducialReading,rad} from './physics.js';
const TASK='microscope-magnification';
function randomSource(seed) {
 let x=seed>>>0;
 return ()=>{
  x=(x+0x6d2b79f5)>>>0;
  let z=Math.imul(x^(x>>>15),x|1);
  z^=z+Math.imul(z^(z>>>7),z|61);
  return ((z^(z>>>14))>>>0)/4294967296;
 };
}
export function createWorld(config) {
 const seed=common(config,TASK);
 const instrument=keys(config.instrument===undefined?{}:config.instrument,['variant'],'instrument');
 const initial=keys(config.initial===undefined?{}:config.initial,
  ['distanceMM','panMM','power','azimuthDeg','tiltDeg','comparatorMM'],'initial');
 const variant=instrument.variant===undefined?(seed%2?'monocular':'binocular'):instrument.variant;
 if(!['monocular','binocular'].includes(variant))throw Error('Invalid variant');
 const distanceMM=number(initial.distanceMM===undefined?24.5:initial.distanceMM,G.distanceMin,G.distanceMax,'distanceMM');
 const panMM=number(initial.panMM===undefined?2.2:initial.panMM,G.panMin,G.panMax,'panMM');
 const azimuthDeg=number(initial.azimuthDeg===undefined?32:initial.azimuthDeg,G.azimuthMin,G.azimuthMax,'azimuthDeg');
 const tiltDeg=number(initial.tiltDeg===undefined?20:initial.tiltDeg,G.tiltMin,G.tiltMax,'tiltDeg');
 const comparatorMM=number(initial.comparatorMM===undefined?
  G.comparatorArmMM*Math.sin(rad(G.comparatorDatumDeg)):initial.comparatorMM,
  G.comparatorMinMM,G.comparatorMaxMM,'comparatorMM');
 const power=initial.power===undefined?false:initial.power;
 if(typeof power!=='boolean')throw Error('Invalid power');

 // EXACT original target construction order; comparator uses no RNG draws.
 const random=randomSource(seed);
 const fo=12+7*random();
 const fe=21+10*random();
 const matrix=lensMatrix(fo,fe);
 const targetM=absoluteMagnification(matrix);
 // A recoverable incremental-encoder origin, not sensor noise or a target.
 const encoderOriginMM=.240;
 let destroyed=false;
 // Cache only this independent optical subsystem's identical physical state.
 let fiducialKey=null,fiducialCache=null;
 const state={phase:'active',action_index:0,clicks:[],result:null,variant,t:0,
  distanceMM,panMM,azimuthDeg,tiltDeg,power,comparatorMM,
  comparatorDriverMM:comparatorMM,encoderMM:0,datumIn:false,datumBlocked:false,
  marks:[],fiducial:null,winding:{focus:0,pan:0,azimuth:0,tilt:0,scan:0}};
 function available(){if(destroyed)throw Error('World destroyed');}
 function active(){available();if(state.phase!=='active')throw Error('Session ended');}
 function refresh() {
  state.winding.focus=(state.distanceMM-G.distanceMin)/G.focusPitch;
  state.winding.pan=state.panMM/G.panPitch;
  state.winding.azimuth=state.azimuthDeg/G.azimuthPitch;
  state.winding.scan=(state.comparatorDriverMM-G.comparatorMinMM)/G.comparatorPitchMM;
  state.encoderMM=state.comparatorMM+encoderOriginMM;
  state.winding.tilt=state.tiltDeg/G.tiltPitch;
  state.marks=markReadings(matrix,state.distanceMM,state.panMM,state.power,state.azimuthDeg,state.tiltDeg);
  const key=`${state.comparatorMM}:${state.power}`;
  if(key!==fiducialKey){fiducialCache=fiducialReading(state.comparatorMM,state.power);fiducialKey=key;}
  state.fiducial=fiducialCache;
 }
 refresh();
 function turn(id,turns) {
  active();number(turns,-Number.MAX_VALUE,Number.MAX_VALUE,'turns');
  if(id==='focus')state.distanceMM=drivenPosition(state.distanceMM,turns,G.focusPitch,G.distanceMin,G.distanceMax);
  else if(id==='pan')state.panMM=drivenPosition(state.panMM,turns,G.panPitch,G.panMin,G.panMax);
  else if(id==='azimuth')state.azimuthDeg=drivenPosition(state.azimuthDeg,turns,G.azimuthPitch,G.azimuthMin,G.azimuthMax);
  else if(id==='tilt')state.tiltDeg=drivenPosition(state.tiltDeg,turns,G.tiltPitch,G.tiltMin,G.tiltMax);
  else if(id==='scan') {
   const next=driveWithPlay(state.comparatorDriverMM,state.comparatorMM,turns,
    G.comparatorPitchMM,state.datumIn?G.datumHeightMM:G.comparatorMinMM,
    G.comparatorMaxMM,G.comparatorPlayMM);
   state.comparatorDriverMM=next.input;state.comparatorMM=next.output;
   if(state.comparatorMM>=G.datumHeightMM)state.datumBlocked=false;
  } else return false;
  refresh();return true;
 }
 function press(id) {
  active();
  if(id==='power')state.power=!state.power;
  else if(id==='datum') {
   if(state.datumIn) {state.datumIn=false;state.datumBlocked=false;}
   else if(state.comparatorMM>=G.datumHeightMM-1e-10) {
    state.datumIn=true;state.datumBlocked=false;
   } else state.datumBlocked=true; // The block would intersect the shoe.
  } else return false;
  // Insertion never translates or measures the follower automatically.
  refresh();return true;
 }
 function advance(seconds) {
  active();number(seconds,0,Number.MAX_VALUE,'seconds');
  const next=number(state.t+seconds,0,Number.MAX_VALUE,'model time');
  if(seconds>0 && next<=state.t)throw Error('Wait is below model-time precision');
  state.t=next;refresh();
 }
 function read(){available();return structuredClone(state);}
 function answer(action) {
  active();keys(action,['action','M'],'answer');
  if(action.action!=='answer')throw Error('Invalid answer action');
  const reported=number(action.M,0,Number.MAX_VALUE,'M');
  const tolerance=Math.max(1.5,.04*targetM);
  const success=Math.abs(reported-targetM)<=tolerance;
  state.result={success,submitted:{M:reported},tolerance:{absolute:1.5,relative:.04,combination:'maximum'}};
  state.phase=success?'success':'failed';return structuredClone(state.result);
 }
 function destroy(){destroyed=true;}
 return {state,turn,press,advance,read,answer,destroy};
}
