import {common, keys, number} from '../shared/validate.js';
import {G, mechanicalBodies} from './geometry.js';
import {clamp, quantize, opticalPattern, detectorCounts, createClearanceRecorder} from './physics.js';

export function createWorld(config) {
 const seed = common(config, 'young-double-slit');
 keys(config.instrument ?? {}, ['variant'], 'instrument');
 const variant = config.instrument?.variant ?? (seed%2 ? 'bench' : 'module');
 if (!['bench','module'].includes(variant)) throw Error('Invalid variant');
 const l=G.layouts[variant];
 let rng=seed>>>0;
 const random=()=>{rng=(rng+0x6d2b79f5)>>>0;let t=rng;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
 // The specimen is closure-private. No target or analytic fringe spacing
 // is put in state, audit data, the encoder display or the reference policy.
 const specimen=Object.freeze({spacingMM:.22+.20*random(),widthMM:G.slit.width,heightMM:G.slit.height});
 // Same four pose draws in the same order; no new specimen/nuisance draws.
 // Stay inside the original travel with useful light even before centring.
 const defaults={distanceMM:l.distanceDefault,slitOffsetMM:(random()>.5?1:-1)*(1.2+.4*random()),
  screenYawDeg:(random()>.5?1:-1)*(13.5+.9*random()),probeMM:-8,power:false};
 const initial=config.initial??{};
 keys(initial,Object.keys(defaults),'initial');
 const limits={distanceMM:[l.distanceMin,l.distanceMax],slitOffsetMM:[G.slit.min,G.slit.max],
  screenYawDeg:[G.yaw.min,G.yaw.max],probeMM:[G.probe.min,G.probe.max]};
 const state={phase:'active',action_index:0,clicks:[],result:null,variant,t:0};
 for (const name of Object.keys(limits)) state[name]=initial[name]===undefined?defaults[name]
  :number(initial[name],...limits[name],'initial.'+name);
 state.power=initial.power===undefined?defaults.power:initial.power;
 if(typeof state.power!=='boolean')throw Error('Invalid initial.power');
 state.winding={};
 const controls={distance:['distanceMM',G.distance.pitch],slit:['slitOffsetMM',G.slit.pitch],
  yaw:['screenYawDeg',G.yaw.pitch],probe:['probeMM',G.probe.pitch]};
 const wind=()=>{for(const [id,[name,pitch]] of Object.entries(controls))state.winding[id]=state[name]/pitch;};
 wind();
 // Private diagnostics only: no additions to the public instrument read bus.
 // Record at the actual unquantized endpoints of EVERY mechanical action,
 // including actions taken without rendering and excursions later undone.
 const mechanicalRecorder=createClearanceRecorder(mechanicalBodies(variant),state);
 state.mechanics=mechanicalRecorder.snapshot();
 const auditMotion=()=>{state.mechanics=mechanicalRecorder.observe(state,state.action_index);};
 let destroyed=false;
 const alive=()=>{if(destroyed)throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active')throw Error('Session ended');};
 const setup=()=>({distanceMM:state.distanceMM,slitOffsetMM:state.slitOffsetMM,
  screenYawDeg:state.screenYawDeg,foilYawDeg:G.slit.mountYawDeg,
  wavelengthNm:l.wavelengthNm,power:state.power});

 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  const control=controls[id];if(!control)return false;
  const [name,pitch]=control;
  state[name]=clamp(state[name]+turns*pitch,...limits[name]);wind();auditMotion();return true;
 }
 function press(id) {
  active();if(id!=='power')return false;
  state.power=!state.power;auditMotion();return true;
 }
 function advance(seconds) {active();number(seconds,0,120,'seconds');state.t+=seconds;auditMotion();}
 // Retain only the current physical screen image. Moving the contact pickup
 // does not change incident light; changing ANY optical pose invalidates it.
 // This is a renderer luminance cache, never a recorded measurement trace.
 let screenKey=null,screenProfile,screenImage;
 function read() {
  alive();const s=setup();
  // Complete native display bus. Image arrays contain quantized luminance,
  // not fringe coordinates or target metadata; the policy cannot use them.
  const key=[s.power,s.distanceMM,s.slitOffsetMM,s.screenYawDeg,s.foilYawDeg].join('/');
  if(key!==screenKey) {
   screenKey=key;
   screenProfile=new Uint8Array(G.screen.pixels);
   screenImage=new Uint8Array(G.screen.pixels*G.screen.rows);
   if(state.power) {
    const intensity=opticalPattern(s,specimen);
    for(let i=0;i<G.screen.pixels;i++) {
     const u=(i/(G.screen.pixels-1)-.5)*G.screen.width;
     screenProfile[i]=Math.round(255*intensity(u));
     for(let j=0;j<G.screen.rows;j++) {
      const v=(.5-j/(G.screen.rows-1))*G.screen.height;
      screenImage[j*G.screen.pixels+i]=Math.round(255*intensity(u,v));
     }
    }
   }
  }
  const slitProfile=new Uint8Array(400);
  for(let i=0;i<slitProfile.length;i++) {
   const x=(i+.5)/400*1.6-.8;
   slitProfile[i]=Math.abs(Math.abs(x)-specimen.spacingMM/2)<specimen.widthMM/2?255:0;
  }
  return {power:state.power,wavelengthNm:l.wavelengthNm,
   foilYawDeg:quantize(G.slit.mountYawDeg,.1), // Fixed-holder calibration plate.
   distanceMM:quantize(state.distanceMM,G.distance.resolution),
   slitOffsetMM:quantize(state.slitOffsetMM,G.slit.resolution),
   screenYawDeg:quantize(state.screenYawDeg,G.yaw.resolution),
   probeMM:quantize(state.probeMM,G.probe.resolution),
   counts:detectorCounts(state.probeMM,s,specimen,G.probe.aperture,G.probe.apertureHeight),
   screenProfile,screenImage,slitProfile};
 }
 function answer(action) {
  active();keys(action,['action','spacing'],'answer');
  if(action.action!=='answer')throw Error('Invalid answer action');
  const spacing=number(action.spacing,-Number.MAX_VALUE,Number.MAX_VALUE,'spacing');
  auditMotion();
  const correct=Math.abs(spacing-specimen.spacingMM)<=Math.max(G.tolerance.absoluteMM,G.tolerance.relative*specimen.spacingMM);
  state.result={correct,submitted:{spacing},checks:{spacing:correct}};
  state.phase=correct?'success':'failed';return structuredClone(state.result);
 }
 return {state,read,turn,press,advance,answer,
  pick:()=>false,move:()=>false,rotate:()=>false,release:()=>false,
  destroy(){destroyed=true;}};
}
