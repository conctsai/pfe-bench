import {random} from '../optics/physics.js';
import {common,keys,number} from '../shared/validate.js';
import {G,mechanicalAudit} from './diffraction-geometry.js';
import {clamp,servo,sensorProfile,cursorADU} from './diffraction-physics.js';

export function createDiffractionWorld(config){
 const seed=common(config,'micrometer');
 const instrument=keys(config.instrument??{},['design','kind','material'],'instrument');
 if(instrument.design!==G.design)throw Error('Invalid diffraction design');
 const kind=instrument.kind??'mechanical',material=instrument.material??'steel';
 if(!['mechanical','digital'].includes(kind)||!['steel','copper'].includes(material))throw Error('Invalid instrument');
 const initial=keys(config.initial??{},['diameter','length','power','focus','wireOffset','cursorA','cursorB','span','gain'],'initial');
 // Identical first draw, limits and distribution to the legacy wire. It is
// closure-private for grading; the renderer receives only its mesh dimensions.
 const rng=random(seed),diameter=number(initial.diameter??(.4+3.2*rng()),.2,5,'diameter');
 const length=number(initial.length??50,40,60,'length');
 const power=initial.power??false;if(typeof power!=='boolean')throw Error('Invalid power');
 // Deterministic setup only: independent of the unchanged specimen RNG draw.
 const focus=number(initial.focus??522,G.focusMin,G.focusMax,'focus');
 const wireOffset=number(initial.wireOffset??-6,G.wireMin,G.wireMax,'wireOffset');
 const span=initial.span??10.24,gain=initial.gain??1;
 if(!G.spans.includes(span)||!G.gains.includes(gain))throw Error('Invalid display range');
 const bound=G.pixels/2*G.pixelMm-G.pixelMm;
 const quant=x=>Number((Math.round(x/G.cursorResolution)*G.cursorResolution).toFixed(4));
 const state={task:'micrometer',seed,instrument:{design:G.design,kind,material},
  specimenMesh:{radius:diameter/2,length},phase:'active',result:null,action_index:0,clicks:[],
  time:0,power,flux:power?1:0,focus,focusTarget:focus,focusVelocity:0,
  wireOffset,wireTarget:wireOffset,wireVelocity:0,
  cursorA:quant(number(initial.cursorA??-.30,-bound,bound,'cursorA')),
  cursorB:quant(number(initial.cursorB??.30,-bound,bound,'cursorB')),
  span,gain,winding:{focus:focus/G.focusPitch,wire:wireOffset/G.wirePitch,cursorA:0,cursorB:0},
  capture:{time:0,focus,wireOffset,flux:power?1:0},maxPenetration:0,evidence:[]};
 state.winding.cursorA=state.cursorA/G.cursorPitch;state.winding.cursorB=state.cursorB/G.cursorPitch;
 let destroyed=false,profileKey='',profile=null;
 const active=()=>{if(destroyed||state.phase!=='active')throw Error('Session ended');};
 function record(){
  const p=mechanicalAudit(state);state.maxPenetration=Math.max(state.maxPenetration,p.max_penetration);
  state.evidence.push({step:state.action_index,time:state.time,focus:state.focus,wireOffset:state.wireOffset,
   focusTarget:state.focusTarget,cursorA:state.cursorA,cursorB:state.cursorB,power:state.power});
  if(state.evidence.length>2000)state.evidence.splice(0,500);
 }
 function turn(id,turns){
  active();number(turns,-20,20,'turns');
  if(id==='focus')state.focusTarget=clamp(state.focusTarget+G.focusPitch*turns,G.focusMin,G.focusMax);
  else if(id==='wire')state.wireTarget=clamp(state.wireTarget+G.wirePitch*turns,G.wireMin,G.wireMax);
  else if(['cursorA','cursorB'].includes(id))state[id]=quant(clamp(state[id]+G.cursorPitch*turns,-bound,bound));
  else return false;
  state.winding.focus=state.focusTarget/G.focusPitch;state.winding.wire=state.wireTarget/G.wirePitch;
  state.winding.cursorA=state.cursorA/G.cursorPitch;state.winding.cursorB=state.cursorB/G.cursorPitch;
  record();return true;
 }
 function press(id){
  active();
  if(id==='laser')state.power=!state.power;
  else if(id==='span')state.span=G.spans[(G.spans.indexOf(state.span)+1)%G.spans.length];
  else if(id==='gain')state.gain=G.gains[(G.gains.indexOf(state.gain)+1)%G.gains.length];
  else return false;
  record();return true;
 }
 function advance(seconds){
  active();number(seconds,0,2,'seconds');
  // Fixed physical substeps, independent of rendered frame rate. Turning the
// remote handwheel commands the servo, but only wait advances the carriage.
  const steps=Math.max(1,Math.ceil(seconds*480)),dt=seconds/steps;
  for(let i=0;i<steps;i++){
   [state.focus,state.focusVelocity]=servo(state.focus,state.focusVelocity,state.focusTarget,dt,G.focusSpeed,G.focusMin,G.focusMax);
   [state.wireOffset,state.wireVelocity]=servo(state.wireOffset,state.wireVelocity,state.wireTarget,dt,G.wireSpeed,G.wireMin,G.wireMax);
   state.flux=(state.power?1:0)+(state.flux-(state.power?1:0))*Math.exp(-dt/.08);
   state.time+=dt;
   const frame=Math.floor((state.time+1e-9)*60)/60;
   if(frame>state.capture.time+1e-9)state.capture={time:frame,focus:state.focus,wireOffset:state.wireOffset,flux:state.flux};
  }
  record();
 }
 function read(){
  if(destroyed)throw Error('World destroyed');
  const key=[state.capture.time,state.span,state.gain].join('/');
  if(key!==profileKey||!profile){profile=sensorProfile(diameter,state.capture,state.span,state.gain);profileKey=key;}
  const cursor=id=>({x:state[id],adu:cursorADU(state[id],diameter,state.capture,state.gain)});
  // Renderer-internal camera state. The profile drives the physical display,
  // but the policy receives only the gated printed-number presentation.
  return {power:state.power,focusMm:Number(state.focus.toFixed(3)),focusCommandMm:Number(state.focusTarget.toFixed(3)),
   wireMm:Number(state.wireOffset.toFixed(3)),wireCommandMm:Number(state.wireTarget.toFixed(3)),
   wavelengthNm:G.wavelengthNm,focalMm:G.focalMm,beamRadiusMm:G.beamRadiusMm,wireLensMm:G.wireToLensMm,
   pixelMm:G.pixelMm,darkADU:G.darkADU,exposureMs:G.exposureS*1000,spanMm:state.span,gain:state.gain,
   frameTime:Number(state.capture.time.toFixed(3)),profile:profile.points,plotStepMm:profile.plotStepMm,
   A:cursor('cursorA'),B:cursor('cursorB')};
 }
 function answer(a){
  active();keys(a,['action','D'],'answer');
  const submitted=number(a.D,0,25,'D'),tolerance=kind==='digital'?.006:.015,error=Math.abs(submitted-diameter);
  const ok=error<=tolerance;
  state.result={submitted:structuredClone(a),error,tolerance,score:ok?1:0};
  state.phase=ok?'success':'failure';return structuredClone(state.result);
 }
 record();
 return {state,turn,press,advance,read,answer,audit:()=>mechanicalAudit(state),destroy(){destroyed=true;}};
}
