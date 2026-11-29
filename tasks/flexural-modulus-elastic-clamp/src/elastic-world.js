import {common,keys,number} from '../shared/validate.js';
import {P} from './protocol-geometry.js';
import {EC_METROLOGY as EM,hNativeMarks,lengthNativeMarks,hStation} from './elastic-metrology.js';
import {clamp,quant,elasticModes,staticSag,freeStep,forceSpectrum,interpolate,G0} from './beam-dynamics.js';

export function seeded(seed) {
 let a=seed>>>0;
 return ()=>{a=(a+0x6d2b79f5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);
  t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
}
export function protocolConfig(config,design,allowed) {
 const seed=common(config,'flexural-modulus');
 const instrument=keys(config.instrument,['design'],'instrument');
 if(instrument.design!==design) throw Error('Invalid design');
 const initial=keys(config.initial===undefined?{}:config.initial,allowed,'initial');
 for(const v of Object.values(initial)) if(v===null) throw Error('Null is not an override');
 return {seed,initial};
}
export function createElasticWorld(config) {
 const {seed,initial}=protocolConfig(config,'elastic-clamp',['power','measuring','drawMM','cursorHz','springNM']);
 // Spring value is private. Only the replaceable cartridge's presence is visible.
 const cartridge=initial.springNM!==undefined;
 const springNM=cartridge?number(initial.springNM,500,2000,'initial.springNM'):P.springNM;
 const random=seeded(seed);
 const beam={lengthMM:305+25*random(),widthMM:18+3*random(),thicknessMM:2.4+.4*random()};
 const specimen={...beam,massG:beam.lengthMM*beam.widthMM*beam.thicknessMM*(2650+150*random())/1e6};
 const E=65+30*random(),zeta=.008+.004*random();
 // Cartridge branch includes two additional high bending modes to bound the
 // DRAW compliance truncation; no quasi-static shape is dropped at release.
 // The legacy three-mode acquisition is intentionally unchanged.
 const modes=elasticModes(specimen,E,springNM,cartridge?5:3,P.movingMassG),sag=staticSag(specimen,E,springNM);
 const shapes=modes.map(m=>Array.from({length:97},(_,i)=>m.shape(i/96)));
 let motion=modes.map(()=>({q:0,v:0})),samples=[],scaleMass=0,destroyed=false;
 const bool=(key,def)=>{const v=initial[key]??def;if(typeof v!=='boolean') throw Error('Invalid '+key);return v;};
 const val=(key,def,lo,hi)=>initial[key]===undefined?def:number(initial[key],lo,hi,key);
 const state={phase:'active',action_index:0,clicks:[],result:null,design:'elastic-clamp',
  beam,t:0,power:bool('power',false),measuring:bool('measuring',true),latched:true,
  drawMM:quant(val('drawMM',0,0,P.drawMaxMM),.001),
  cursorHz:quant(val('cursorHz',20,2,100),.05),fftSpanHz:80,timeSpanS:.5,
  jaws:{length:P.jaws.length.max,width:P.jaws.width.max,thickness:P.jaws.thickness.max},
  recordStatus:'idle',recordElapsed:0,recordCount:0,forceTrace:[],spectrum:[],fftBinHz:0,
  cartridge,...(cartridge?{hTraverseMM:0}:{}),forceCoupling:'REC',massSettledS:0,beamDeflectionMM:Array(97).fill(0),
  sagMM:Array.from({length:97},(_,i)=>sag(i/96)),hookRetractionMM:0};
 const actual={length:beam.lengthMM,width:beam.widthMM,thickness:beam.thicknessMM};
 let nextSample=0,releaseAt=-Infinity;
 const alive=()=>{if(destroyed) throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active') throw Error('Session ended');};
 const resetRecord=()=>{samples=[];state.forceTrace=[];state.spectrum=[];state.fftBinHz=0;
  state.recordStatus='idle';state.recordElapsed=0;state.recordCount=0;};
 function syncMotion() {
  state.beamDeflectionMM=state.beamDeflectionMM.map((_,j)=>
   1000*motion.reduce((sum,v,i)=>sum+v.q*shapes[i][j],0));
 }
 function setDraw() {
  const compliance=modes.reduce((s,m)=>s+1/(m.modalMass*m.omega**2),0);
  const force=state.measuring?0:state.drawMM/1000/compliance;
  motion=modes.map(m=>({q:force/(m.modalMass*m.omega**2),v:0}));syncMotion();
 }
 const dynamicForce=()=>-springNM*motion.reduce((s,v,i)=>s+v.q*shapes[i][0],0);
 // Separate DC bridge path includes gravity about the empty-fixture tare.
 // Both channels are linked to the SAME spring extension, not to the DRAW dial.
 const dcForce=()=>-springNM*(state.sagMM[0]+state.beamDeflectionMM[0])/1000;
 function sample() {
  const force=quant(clamp(dynamicForce(),-2,2),P.forceQuantumN);
  samples.push(force);state.recordCount=samples.length;
  // Every second ADC sample is drawn; the FFT uses every acquired sample.
  if((samples.length-1)%2===0) state.forceTrace.push({t:(samples.length-1)/P.forceSampleHz,value:force*1000});
  if(samples.length>=P.forceRecordS*P.forceSampleHz) state.recordStatus='ready';
 }
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  if(Object.hasOwn(state.jaws,id)) {
   if(!state.measuring) return false;
   const p=P.jaws[id];
   const station=cartridge?hStation(state.hTraverseMM):'SPECIMEN';
   if(id==='thickness'&&station==='TRANSIT') return false;
   const stop=id==='thickness'&&station==='ANVILS'?0:actual[id];
   state.jaws[id]=clamp(state.jaws[id]+p.pitch*turns,stop,p.max);
  } else if(id==='hTraverse'&&cartridge) {
   // Cross-feed cannot sweep a closed spindle through the retained strip.
   if(!state.measuring||state.jaws.thickness<EM.traverseOpenMM) return false;
   state.hTraverseMM=quant(clamp(state.hTraverseMM+EM.traversePitchMM*turns,0,EM.traverseMaxMM),.1);
  } else if(id==='draw') {
   if(state.measuring || !state.latched) return false;
   state.drawMM=quant(clamp(state.drawMM+P.drawPitchMM*turns,0,P.drawMaxMM),.001);
   resetRecord();setDraw();
  } else if(id==='cursorCoarse' || id==='cursorFine') {
   state.cursorHz=quant(clamp(state.cursorHz+(id==='cursorCoarse'?5:.1)*turns,2,100),.05);
  } else return false;
  return true;
 }
 function press(id) {
  active();
  if(id==='power') {state.power=!state.power;if(!state.power) resetRecord();}
  else if(id==='measure') {
   state.measuring=!state.measuring;state.latched=true;state.drawMM=0;state.hookRetractionMM=0;
   for(const id of Object.keys(state.jaws)) state.jaws[id]=P.jaws[id].max;
   motion=modes.map(()=>({q:0,v:0}));state.massSettledS=0;scaleMass=0;resetRecord();syncMotion();
  } else if(id==='latch') {
   if(state.measuring) return false;
   if(state.latched) {
    state.latched=false;releaseAt=state.t;state.hookRetractionMM=0;
    if(state.recordStatus==='armed' && state.power) {
     state.recordStatus='recording';state.recordElapsed=0;nextSample=1/P.forceSampleHz;sample();
    }
   } else {
    // The spring return catches the quiet end at zero draw; it is not an excitation.
    state.latched=true;state.drawMM=0;state.hookRetractionMM=0;setDraw();resetRecord();
   }
  } else if(id==='arm') {
   if(!state.power || state.measuring || !state.latched) return false;
   resetRecord();state.recordStatus='armed';
  } else if(id==='fft') {
   if(!state.power || !['ready','fft'].includes(state.recordStatus)) return false;
   const f=forceSpectrum(samples,P.forceSampleHz,4);
   state.spectrum=f.magnitudes;state.fftBinHz=f.binHz;state.recordStatus='fft';
  } else if(id==='bridge') state.forceCoupling=state.forceCoupling==='REC'?'DC':'REC';
  else if(id==='band') state.fftSpanHz=state.fftSpanHz===80?6:80;
  else if(id==='time') state.timeSpanS=state.timeSpanS===.5?4:.5;
  else return false;
  return true;
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');
  let left=seconds;
  while(left>1e-10) {
   let dt=left;
   if(state.recordStatus==='recording') dt=Math.min(dt,nextSample-state.recordElapsed);
   // Exact modal motion between ADC clock ticks; no fictitious slowed carrier.
   if(!state.latched && !state.measuring) motion=motion.map((v,i)=>freeStep(v.q,v.v,modes[i].omega,zeta,dt));
   state.t+=dt;left-=dt;
   if(state.recordStatus==='recording') {
    state.recordElapsed+=dt;
    if(state.recordElapsed>=nextSample-1e-9) {sample();nextSample+=1/P.forceSampleHz;}
   }
   if(!state.measuring) {
    state.massSettledS+=dt;
    const load=specimen.massG+(!state.latched?dynamicForce()/G0*1000:0);
    scaleMass=load+(scaleMass-load)*Math.exp(-dt/.30);
   }
  }
  state.hookRetractionMM=state.latched?0:8*clamp((state.t-releaseAt)/.025,0,1);
  syncMotion();
 }
 function read() {
  alive();
  const station=cartridge?hStation(state.hTraverseMM):'SPECIMEN';
  const contact=Object.fromEntries(Object.keys(state.jaws).map(id=>[id,
   state.measuring&&(id!=='thickness'||station==='SPECIMEN')&&Math.abs(state.jaws[id]-actual[id])<1e-7]));
  const magnitude=state.spectrum.length?interpolate(state.spectrum,state.cursorHz/state.fftBinHz)*1000:null;
  return {power:state.power,measuring:state.measuring,latched:state.latched,
   lengthMM:cartridge?null:quant(state.jaws.length,.1),widthMM:quant(state.jaws.width,.01),
   thicknessMM:cartridge?null:quant(state.jaws.thickness,.01),contact,
   ...(cartridge?{lengthScale:lengthNativeMarks(state.jaws.length),hScale:hNativeMarks(state.jaws.thickness),
    hStation:station,hAnvilContact:state.measuring&&station==='ANVILS'&&state.jaws.thickness<1e-7}:{}),
   massG:state.measuring?null:quant(scaleMass,.01),
   massStable:!state.measuring&&state.massSettledS>=3&&(state.latched||Math.abs(dynamicForce())<.0001),
   drawMM:state.drawMM,springNM:cartridge?null:P.springNM,cartridge,
   movingMassG:P.movingMassG,cursorHz:state.cursorHz,forceCoupling:state.forceCoupling,
   dcForceMN:state.power&&state.forceCoupling==='DC'?quant(dcForce()*1000,.01):null,
   cursorMagnitudeMN:magnitude===null?null:quant(magnitude,.001),
   liveForceMN:state.power?quant(dynamicForce()*1000,.01):null,
   overload:Math.abs(dynamicForce())>2,recordStatus:state.recordStatus,recordCount:state.recordCount,
   recordSeconds:P.forceRecordS,sampleHz:P.forceSampleHz,fftBinHz:state.fftBinHz,
   fftSpanHz:state.fftSpanHz,timeSpanS:state.timeSpanS};
 }
 function answer(a) {
  active();keys(a,['action','modulus'],'answer');if(a.action!=='answer') throw Error('Invalid action');
  const modulus=number(a.modulus,-Number.MAX_VALUE,Number.MAX_VALUE,'modulus');
  const correct=Math.abs(modulus-E)<=P.tolerance*E;
  state.result={correct,score:correct?1:0,submitted:{modulus},checks:{modulus:correct}};
  state.phase=correct?'success':'failed';return structuredClone(state.result);
 }
 if(state.measuring) state.drawMM=0;
 setDraw();
 return {state,turn,press,advance,read,answer,pick:()=>false,move:()=>false,
  rotate:()=>false,release:()=>false,destroy(){destroyed=true;}};
}
