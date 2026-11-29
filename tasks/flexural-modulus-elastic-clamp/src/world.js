import {common, keys, number} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp, quantize, modalResponse, settleResponse, displacementMM, supportLoads} from './physics.js';

export function createWorld(config) {
 const seed = common(config, 'flexural-modulus');
 for(const name of ['instrument','initial']) {
  const v=config[name];
  if(v===null || (v && typeof v==='object' && Object.values(v).some(x=>x===null)))
   throw Error('Invalid '+name+': null is not an override');
 }
 const instrument = keys(config.instrument ?? {}, ['variant','thicknessReadout'], 'instrument');
 const variant = instrument.variant ?? (seed%2 ? 'bench' : 'module');
 if (!['bench','module'].includes(variant)) throw Error('Invalid variant');
 const thicknessReadout = instrument.thicknessReadout ?? 'digital';
 if (!['digital','micrometer'].includes(thicknessReadout)) throw Error('Invalid thicknessReadout');
 let rstate = seed >>> 0;
 function random() {
  rstate = (rstate + 0x6d2b79f5) >>> 0;
  let x = rstate;
  x = Math.imul(x^(x>>>15),x|1);
  x ^= x+Math.imul(x^(x>>>7),x|61);
  return ((x^(x>>>14))>>>0)/4294967296;
 }
 const bench = variant === 'bench';
 const beam = {
  lengthMM:(bench?310:255)+(bench?35:30)*random(),
  widthMM:(bench?25:16)+(bench?5:4)*random(),
  thicknessMM:(bench?4:3)+.8*random()
 };
 // Mass, stiffness and damping are private. Only the actual meters expose them.
 const density = (bench?7450:2600)+(bench?500:290)*random();
 const specimen = {...beam,massG:beam.lengthMM*beam.widthMM*beam.thicknessMM*density/1e6};
 const modulusGPa = (bench?165:62)+(bench?55:30)*random();
 const damping = .0035+.003*random();
 const initial = keys(config.initial ?? {}, ['frequencyHz','power','measuring',
  'excitation','drive','gapMM','leftFraction','rightFraction','supportLocks'], 'initial');
 const locks=keys(initial.supportLocks===undefined?{}:initial.supportLocks,['left','right'],'initial.supportLocks');
 for(const v of Object.values(locks)) if(typeof v!=='boolean') throw Error('Invalid support lock');
 const value = (key, fallback, lo, hi) => initial[key] === undefined ? fallback
  : number(initial[key],lo,hi,'initial.'+key);
 const bool = (key,fallback) => {
  const v=initial[key] === undefined ? fallback : initial[key];
  if (typeof v!=='boolean') throw Error('Invalid initial.'+key);
  return v;
 };
 const excitation = initial.excitation ?? 'end';
 if (!['end','centre'].includes(excitation)) throw Error('Invalid initial.excitation');
 const state = {
  phase:'active', action_index:0, clicks:[], result:null,
  thicknessReadout, variant, beam, t:0, power:bool('power',false), measuring:bool('measuring',true),
  excitation, sweeping:false,supportLocks:{left:locks.left??false,right:locks.right??false},
  frequencyHz:quantize(value('frequencyHz',150,70,900),G.frequency.resolution),
  drive:quantize(value('drive',1,.2,2),G.drive.resolution),
  gapMM:quantize(value('gapMM',1.5,.5,3),G.gap.resolution),
  leftMM:beam.lengthMM*value('leftFraction',.18,.16,.30),
  rightMM:beam.lengthMM*value('rightFraction',.82,.70,.84),
  jaws:{length:G.jaws.length.max,width:G.jaws.width.max,thickness:G.jaws.thickness.max},
  trace:[], beamDeflectionMM:Array(65).fill(0), massSettledS:0
 };
 let response={re:0,im:0,modes:[{re:0,im:0,tau:.12},{re:0,im:0,tau:.12}]};
 let scaleMassG=0, sampleClock=0, destroyed=false;
 const actual = {length:beam.lengthMM,width:beam.widthMM,thickness:beam.thicknessMM};
 const alive = () => {if(destroyed) throw Error('World destroyed');};
 const active = () => {alive(); if(state.phase!=='active') throw Error('Session ended');};

 function turn(id, turns) {
  active(); number(turns,-20,20,'turns');
  if (id==='coarse' || id==='fine') {
   state.sweeping=false;
   const pitch=id==='fine'?G.frequency.finePitch:G.frequency.coarsePitch;
   state.frequencyHz=quantize(clamp(state.frequencyHz+turns*pitch,70,900),.1);
  } else if (id==='drive' || id==='gap') {
   const p=G[id], key=id==='drive'?'drive':'gapMM';
   state[key]=quantize(clamp(state[key]+turns*p.pitch,p.min,p.max),p.resolution);
  } else if (id==='left' || id==='right') {
   if((state.supportLocks.left||state.supportLocks.right) &&
    !(state.measuring&&Math.abs(state.jaws.thickness-actual.thickness)<1e-6)) return false;
   const [lo,hi]=G.support[id], key=id+'MM';
   state[key]=clamp(quantize(state[key]+turns*G.support.pitch,.1),
    lo*beam.lengthMM,hi*beam.lengthMM);
  } else if (Object.hasOwn(G.jaws,id)) {
   if(!state.measuring) return false; // Mechanical clutch locked in RUN.
   const p=G.jaws[id];
   state.jaws[id]=clamp(state.jaws[id]+turns*p.pitch,actual[id],p.max);
   if(id==='thickness' && Math.abs(state.jaws[id]-actual[id])<1e-6) {
    // Inelastic capture by the thickness contacts removes residual vibration.
    response={re:0,im:0,modes:response.modes.map(v=>({...v,re:0,im:0}))};
    state.beamDeflectionMM.fill(0);
   }
  } else return false;
  if(!['coarse','fine'].includes(id)) state.trace=[];
  return true;
 }

 function press(id) {
  active();
  if (id==='power') {state.power=!state.power; if(!state.power) state.sweeping=false;}
  else if (id==='leftLock' || id==='rightLock') {
   // Service interlock: actual h contacts grip and damp the beam BEFORE a cuff
   // can change detent. A freely vibrating beam cannot be erased by unlocking.
   if(!(state.measuring&&Math.abs(state.jaws.thickness-actual.thickness)<1e-6)) return false;
   // Rollers allow axial travel while the service contacts hold the quiet beam.
   const side=id==='leftLock'?'left':'right';state.supportLocks[side]=!state.supportLocks[side];
   response={re:0,im:0,modes:[]};state.beamDeflectionMM.fill(0);state.sweeping=false;
  }
  else if (id==='excitation') state.excitation=state.excitation==='end'?'centre':'end';
  else if (id==='measure') {
   state.measuring=!state.measuring;
   // Common release lever opens the spring-return jaws; it does not measure.
   for(const id of Object.keys(G.jaws)) state.jaws[id]=G.jaws[id].max;
   state.sweeping=false; state.massSettledS=0; scaleMassG=0;
  } else if (id==='sweep') {
   if(!state.power || state.measuring) return false;
   state.sweeping=!state.sweeping;
  } else return false;
  if(id!=='sweep') state.trace=[]; // A new excitation/setup starts a new acquisition.
  return true;
 }

 function read() {
  alive();
  const amplitude = Math.hypot(response.re,response.im)*1e6;
  const contact=Object.fromEntries(Object.keys(G.jaws).map(id=>
   [id,state.measuring && Math.abs(state.jaws[id]-actual[id])<1e-6]));
  return {
   power:state.power, measuring:state.measuring, excitation:state.excitation,
   sweeping:state.sweeping,supportLocks:{...state.supportLocks},
   frequencyHz:state.power?quantize(state.frequencyHz,.1):null,
   amplitudeUM:state.power?quantize(amplitude,G.amplitudeResolutionUM):null,
   overload:amplitude>G.amplitudeMaxUM,
   massG:state.measuring?null:quantize(scaleMassG,G.massResolutionG),
   massStable:!state.measuring && state.massSettledS>=2.5,
   lengthMM:quantize(state.jaws.length,G.jaws.length.resolution),
   widthMM:quantize(state.jaws.width,G.jaws.width.resolution),
   thicknessMM:quantize(state.jaws.thickness,G.jaws.thickness.resolution),
   contact, leftMM:quantize(state.leftMM,.1), rightMM:quantize(state.rightMM,.1),
   gapMM:quantize(state.gapMM,.01),drive:quantize(state.drive,.01)
  };
 }

 function advance(seconds) {
  active(); number(seconds,0,120,'seconds');
  let remaining=seconds;
  while(remaining>1e-9) {
   const dt=Math.min(.04,remaining); remaining-=dt;
   if(state.sweeping) {
    state.frequencyHz=Math.min(900,state.frequencyHz+G.sweepRateHzS*dt);
    if(state.frequencyHz>=900) state.sweeping=false;
   }
   const target=modalResponse(specimen,modulusGPa,damping,state);
   response=settleResponse(response,target,dt);
   if(!state.measuring) {
    state.massSettledS+=dt;
    const loads=supportLoads(specimen,state.leftMM,state.rightMM);
    const weighedMassG=(loads.leftN+loads.rightN)/9.80665*1000;
    scaleMassG=weighedMassG+(scaleMassG-weighedMassG)*Math.exp(-dt/.30);
   }
   state.t+=dt; sampleClock+=dt;
   if(sampleClock>=.24 && state.power && !state.measuring) {
    sampleClock=0;
    const m=read(), p={frequencyHz:m.frequencyHz,amplitudeUM:m.amplitudeUM};
    if(state.trace.at(-1)?.frequencyHz===p.frequencyHz) state.trace[state.trace.length-1]=p;
    else state.trace.push(p);
    if(state.trace.length>256) state.trace.shift();
   }
  }
  const phase=2*Math.PI*state.frequencyHz*state.t;
  state.beamDeflectionMM=state.beamDeflectionMM.map((_,i)=>displacementMM(response,i/64,phase));
 }

 function answer(action) {
  active(); keys(action,['action','modulus'],'answer');
  if(action.action!=='answer') throw Error('Invalid answer action');
  const modulus=number(action.modulus,-Number.MAX_VALUE,Number.MAX_VALUE,'modulus');
  const correct=Math.abs(modulus-modulusGPa)<=G.modulusTolerance*modulusGPa;
  state.result={correct,score:correct?1:0,submitted:{modulus},checks:{modulus:correct}};
  state.phase=correct?'success':'failed';
  return structuredClone(state.result);
 }

 return {state,turn,press,advance,read,answer,
  // The beam is captive in its nodal threads; generic grab/rotate cannot detach it.
  pick:()=>false,move:()=>false,rotate:()=>false,release:()=>false,
  destroy(){destroyed=true;}};
}
