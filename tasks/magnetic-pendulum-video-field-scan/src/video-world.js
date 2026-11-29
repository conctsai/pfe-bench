import {common,keys,number,integer} from '../shared/validate.js';
import {G} from './geometry.js';
import {V} from './video-geometry.js';
import {clamp,quantize,generateSpecimen,additionalDecay} from './physics.js';
import {gapFieldMT,currentAfter,hallVoltage,stepMotion,framePosition} from './video-physics.js';

export function createVideoWorld(config){
 const seed=common(config,'magnetic-pendulum');
 const instrument=keys(config.instrument??{},['design'],'instrument');
 if(instrument.design!==V.design) throw Error('Invalid instrument.design');
 const initial=keys(config.initial??{},['tap','magnet','plate','launchDeg'],'initial');
 const device=generateSpecimen(seed); // No conductor parameters in the public display/state.
 const fieldTap=integer(initial.tap??1,0,3,'initial.tap');
 const magnet=initial.magnet===undefined?false:initial.magnet;
 if(typeof magnet!=='boolean') throw Error('Invalid initial.magnet');
 const plate=initial.plate===undefined?'solid':initial.plate;
 if(!['solid','slotted'].includes(plate)) throw Error('Invalid initial.plate');
 const launchDeg=quantize(initial.launchDeg===undefined?10:
  number(initial.launchDeg,4,12,'initial.launchDeg'),G.angleQuantumDeg);
 const state={phase:'active',action_index:0,clicks:[],result:null,design:V.design,variant:V.design,t:0,
  prescribedFieldMT:device.prescribedFieldMT,fieldTap,magnet,
  currentA:magnet?V.coil.currentsA[fieldTap]:0,plate,launchDeg,probeMm:0,
  thetaDeg:launchDeg,velocityDegS:0,elapsed:0,running:false,
  armed:false,recording:false,clips:[],selectedClip:-1,frameIndex:0,displayMode:'LIVE',crop:false,
  videoFrame:null,notice:'CLAMPED / CAMERA LIVE',
  winding:{field:fieldTap/V.coil.tapPitch,launch:launchDeg,probe:0,frame:0}};
 let destroyed=false,run=null,captureIndex=-1;
 // Position-indexed footage: every frame is sampled from the torque integration.
 // It is not an extrema list; only the manually selected frame is on the display.
 const films=[];
 const targetCurrent=()=>state.magnet?V.coil.currentsA[state.fieldTap]:0;
 const settled=()=>Math.abs(gapFieldMT(state.currentA-targetCurrent()))<=.01;
 function alive(){if(destroyed) throw Error('World destroyed');}
 function active(){alive();if(state.phase!=='active') throw Error('Session ended');}
 function idle(){if(!state.running) return true;state.notice='BRAKE TO ADJUST';return false;}
 function syncFrame(){
  const film=films[state.selectedClip];
  if(film && state.displayMode!=='LIVE'){
   state.frameIndex=clamp(state.frameIndex,0,film.frames.length-1);
   const f=film.frames[state.frameIndex];
   state.videoFrame={...f,index:state.frameIndex,time:state.frameIndex/V.camera.fps,
    plate:film.plate,probeMm:0,currentA:film.currentA,clip:state.selectedClip+1};
  }else{
   const thetaRad=state.thetaDeg*Math.PI/180;
   state.videoFrame={thetaRad,...framePosition(thetaRad),index:null,time:state.elapsed,
    plate:state.plate,probeMm:state.probeMm,currentA:state.currentA,clip:null};
  }
  state.winding.frame=state.frameIndex/V.camera.framePitch;
 }
 function saveFrame(theta){
  const film=films[captureIndex];
  film.frames.push({thetaRad:theta,...framePosition(theta)});
  state.clips[captureIndex].frameCount=film.frames.length;
  if(state.displayMode==='RECORD') state.frameIndex=film.frames.length-1;
  if(film.frames.length===V.camera.durationS*V.camera.fps+1){
   state.recording=false;state.displayMode='REPLAY';state.selectedClip=captureIndex;state.frameIndex=0;
   state.notice='32 s MEMORY END / REPLAY';
  }
 }
 function startCapture(){
  captureIndex=films.length;
  const film={plate:state.plate,tap:state.fieldTap,currentA:state.currentA,frames:[]};films.push(film);
  state.clips.push({id:captureIndex+1,plate:film.plate,tap:film.tap,
   currentA:quantize(film.currentA,.001),frameCount:0,fps:V.camera.fps});
  state.selectedClip=captureIndex;state.frameIndex=0;state.displayMode='RECORD';
  state.recording=true;state.armed=false;saveFrame(run.y.theta);
 }
 function seek(index){
  const film=films[state.selectedClip];
  if(!film){state.notice='NO RECORDED FRAMES';return false;}
  state.displayMode='REPLAY';state.frameIndex=clamp(Math.round(index),0,film.frames.length-1);
  state.notice='MANUAL FRAME / REPLAY';syncFrame();return true;
 }
 function turn(id,turns){
  active();number(turns,-20,20,'turns');
  if(id==='frame') return seek(state.frameIndex+turns*V.camera.framePitch);
  if(!['field','launch','probe'].includes(id)||!idle()) return false;
  if(id==='field'){
   state.fieldTap=Math.round(clamp(state.fieldTap+turns*V.coil.tapPitch,0,3));
   state.winding.field=state.fieldTap/V.coil.tapPitch;
  }else if(id==='launch'){
   state.launchDeg=quantize(clamp(state.launchDeg+turns,4,12),G.angleQuantumDeg);
   state.thetaDeg=state.launchDeg;state.winding.launch=state.launchDeg;
  }else{
   state.probeMm=quantize(clamp(state.probeMm+turns*V.hall.pitchMm,0,V.hall.travelMm),V.hall.quantumMm);
   state.winding.probe=state.probeMm/V.hall.pitchMm;
  }
  state.notice=settled()?'CLAMPED':'CURRENT SETTLING';syncFrame();return true;
 }
 function press(id){
  active();
  if(id==='reset'){
   run=null;state.running=false;state.recording=false;state.armed=false;state.elapsed=0;
   state.thetaDeg=state.launchDeg;state.velocityDegS=0;
   if(state.selectedClip>=0) state.displayMode='REPLAY';
   state.notice='BRAKED / FOOTAGE RETAINED';syncFrame();return true;
  }
  if(id==='record'){
   if(state.recording){state.recording=false;state.displayMode='REPLAY';state.notice='RECORD STOPPED';}
   else if(state.running){state.notice='BRAKE TO ARM';return false;}
   else if(films.length>=V.camera.capacity){state.notice='ARCHIVE FULL';return false;}
   else{state.armed=!state.armed;state.notice=state.armed?'CAMERA ARMED / EXT TRIGGER':'CAMERA DISARMED';}
   syncFrame();return true;
  }
  if(id==='crop'){state.crop=!state.crop;return true;}
  if(id==='home') return seek(0);
  if(id==='prev') return seek(state.frameIndex-1);
  if(id==='next') return seek(state.frameIndex+1);
  if(id==='clip'){
   if(!films.length){state.notice='NO RECORDED FRAMES';return false;}
   state.selectedClip=(state.selectedClip+1)%films.length;return seek(0);
  }
  if(!['magnet','plate','release'].includes(id)||!idle()) return false;
  if(id==='magnet'){state.magnet=!state.magnet;state.notice=settled()?'CLAMPED':'CURRENT SETTLING';}
  if(id==='plate'){state.plate=state.plate==='solid'?'slotted':'solid';state.notice='CASSETTE LATCHED';}
  if(id==='release'){
   if(state.probeMm!==0){state.notice='PARK HALL PROBE';return false;}
   if(!settled()){state.notice='CURRENT SETTLING';return false;}
   state.currentA=targetCurrent();
   run={time:0,ticks:0,fieldMT:gapFieldMT(state.currentA),plate:state.plate,
    y:{theta:state.launchDeg*Math.PI/180,omega:0,heat:0}};
   state.running=true;state.elapsed=0;state.notice=state.armed?'CAMERA RECORDING':'FREE MOTION / NOT RECORDING';
   state.displayMode='LIVE';if(state.armed) startCapture();
  }
  syncFrame();return true;
 }
 function advance(seconds){
  active();number(seconds,0,120,'seconds');state.t+=seconds;
  if(!state.running){
   state.currentA=currentAfter(state.currentA,targetCurrent(),seconds);
   if(state.notice==='CURRENT SETTLING' && settled()) state.notice='CLAMPED / CURRENT READY';
   syncFrame();return;
  }
  run.time+=seconds;
  // A fixed physical clock grid is independent of action/wait subdivision.
  const ticks=Math.floor((run.time+1e-10)/V.solver.dt),frameTicks=Math.round(1/(V.camera.fps*V.solver.dt));
  while(run.ticks<ticks){
   run.y=stepMotion(run.y,V.solver.dt,device,run.plate,run.fieldMT);run.ticks++;
   if(state.recording && run.ticks%frameTicks===0) saveFrame(run.y.theta);
  }
  const fraction=Math.max(0,run.time-run.ticks*V.solver.dt);
  const y=fraction>1e-12?stepMotion(run.y,fraction,device,run.plate,run.fieldMT):run.y;
  state.elapsed=run.time;state.thetaDeg=y.theta*180/Math.PI;state.velocityDegS=y.omega*180/Math.PI;
  syncFrame();
 }
 function read(){
  alive();const f=state.videoFrame,clip=state.clips[state.selectedClip];
  return {design:V.design,plate:state.plate,magnet:state.magnet,running:state.running,
   prescribedFieldMT:state.prescribedFieldMT,tap:state.fieldTap,
   setCurrentA:V.coil.currentsA[state.fieldTap],currentA:quantize(state.currentA,.001),
   hallV:hallVoltage(gapFieldMT(state.currentA),state.probeMm),probeMm:state.probeMm,
   probeStatus:state.probeMm===0?'PARKED':state.probeMm===V.hall.travelMm?'IN GAP':'TRANSIT',
   launchDeg:state.launchDeg,armed:state.armed,recording:state.recording,mode:state.displayMode,crop:state.crop,
   notice:state.notice,clipCount:films.length,selectedClip:state.selectedClip,frameIndex:state.frameIndex,
   frameCount:clip?.frameCount??0,clip:clip?structuredClone(clip):null,
   frame:{index:f.index,time:quantize(f.time,.00001),u:f.u,v:f.v,plate:f.plate,clip:f.clip},
   calibration:{fps:V.camera.fps,width:V.camera.width,height:V.camera.height,exposureS:V.camera.exposureS,
    pivotU:V.camera.pivotU,pivotV:V.camera.pivotV,scalePxPerMm:V.camera.scalePxPerMm,
    markerRadiusMm:V.camera.radiusMm,hallZeroV:V.hall.zeroV,hallSensitivityVPerMT:V.hall.sensitivityVPerMT}};
 }
 function answer(action){
  active();keys(action,['action','decay'],'answer');
  if(action.action!=='answer') throw Error('Invalid answer action');
  const decay=number(action.decay,-Number.MAX_VALUE,Number.MAX_VALUE,'decay');
  const expected=additionalDecay(device,device.prescribedFieldMT);
  const correct=Math.abs(decay-expected)<=Math.max(G.toleranceAbs,G.toleranceRel*expected);
  state.result={correct,submitted:{decay},checks:{decay:correct}};state.phase=correct?'success':'failed';
  return structuredClone(state.result);
 }
 syncFrame();
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;films.length=0;}};
}
