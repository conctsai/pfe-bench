import {keys,number} from '../shared/validate.js';
import {P} from './protocol-geometry.js';
import {protocolConfig,seeded} from './elastic-world.js';
import {clamp,quant,beamSection,loadedModes,staticSag,forcedStep,photoVoltage,interpolate,G0} from './beam-dynamics.js';

export function createTipWorld(config) {
 const {seed,initial}=protocolConfig(config,'tip-mass',
  ['power','measuring','frequencyHz','drive','gateMM','positionFraction','loaded','rootRotationalStiffnessNmRad']);
 const rootStiffness=initial.rootRotationalStiffnessNmRad===undefined?Infinity:
  number(initial.rootRotationalStiffnessNmRad,25,150,'initial.rootRotationalStiffnessNmRad');
 const random=seeded(seed);
 const beam={lengthMM:355+30*random(),diameterMM:4+.4*random()};
 const specimen={...beam,massG:Math.PI*beam.diameterMM**2/4*beam.lengthMM*(7650+300*random())/1e6};
 const E=170+45*random(),zeta=.010+.004*random();
 const collarRadiusMM=10,collarWidthMM=8;
 // The removable split steel sleeve has native volume, not an arbitrary mass tag.
 const collarMassG=Math.PI*(collarRadiusMM**2-beam.diameterMM**2/4)*collarWidthMM*.0078;
 const bool=(key,def)=>{const v=initial[key]??def;if(typeof v!=='boolean') throw Error('Invalid '+key);return v;};
 const val=(key,def,lo,hi)=>initial[key]===undefined?def:number(initial[key],lo,hi,key);
 const state={phase:'active',action_index:0,clicks:[],result:null,design:'tip-mass',beam,t:0,
  power:bool('power',false),measuring:bool('measuring',true),excite:false,
  frequencyHz:quant(val('frequencyHz',16,3,80),.01),drive:quant(val('drive',.12,.02,.25),.001),
  gateMM:quant(val('gateMM',3,-3,6),.001),
  positionMM:clamp(quant(beam.lengthMM*val('positionFraction',.70,
   P.massTravel.min/beam.lengthMM,P.massTravel.max/beam.lengthMM),.1),P.massTravel.min,P.massTravel.max),
  mounted:bool('loaded',false),loadProgress:bool('loaded',false)?1:0,loadTarget:bool('loaded',false)?1:0,
  collarRadiusMM,collarWidthMM,massSettledS:0,rootFixture:Number.isFinite(rootStiffness)?'flexure':'rigid',
  jaws:{length:P.jaws.length.max,diameter:P.jaws.diameter.max},
  captureStatus:'live',captureCount:0,timeSpanS:.5,cursorAS:0,cursorBS:.2,
  liveTrace:[],scopeTrace:[],beamDeflectionMM:Array(97).fill(0),sagMM:Array(97).fill(0)};
 let modes=[],shapes=[],motion=[],pickup=[],gains=[],shears=[],sag,senseSag=0,scaleMass=0,destroyed=false;
 const atPhoto=a=>{const x=.96*96,i=Math.floor(x);return a[i]+(a[i+1]-a[i])*(x-i);};
 let phase=0,recent=[],captured=[],adcUntil=1/P.photoSampleHz;
 const actual={length:beam.lengthMM,diameter:beam.diameterMM};
 const {L,I}=beamSection(specimen,true),EI=E*1e9*I;
 const alive=()=>{if(destroyed) throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active') throw Error('Session ended');};
 const transferring=()=>Math.abs(state.loadTarget-state.loadProgress)>1e-9;
 function rebuild() {
  modes=loadedModes(specimen,E,state.mounted?collarMassG:0,state.positionMM,3,rootStiffness);
  shapes=modes.map(m=>Array.from({length:97},(_,i)=>m.shape(i/96)));
  pickup=shapes.map(atPhoto);gains=modes.map(m=>m.shape(.5)/m.modalMass);
  shears=modes.map(m=>m.vector(0)[3]);
  sag=staticSag(specimen,E,Infinity,state.mounted?collarMassG:0,state.positionMM,rootStiffness);
  state.sagMM=Array.from({length:97},(_,i)=>sag(i/96));senseSag=atPhoto(state.sagMM);
  motion=modes.map(()=>({q:0,v:0}));state.beamDeflectionMM.fill(0);
 }
 rebuild();
 const voltage=()=>photoVoltage(senseSag+1000*motion.reduce((s,v,i)=>s+v.q*pickup[i],0),
  beam.diameterMM/2,state.gateMM,P.gateSheetMM);
 const adc=()=>quant(voltage(),P.photoQuantumV);
 const clearCapture=()=>{state.captureStatus='live';state.scopeTrace=[];state.captureCount=0;captured=[];};
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  if(Object.hasOwn(state.jaws,id)) {
   if(!state.measuring || transferring()) return false;
   const p=P.jaws[id];state.jaws[id]=clamp(state.jaws[id]+p.pitch*turns,actual[id],p.max);
  } else if(id==='position') {
   if(!state.measuring || transferring()) return false;
   state.positionMM=clamp(quant(state.positionMM+P.massTravel.pitch*turns,.1),P.massTravel.min,P.massTravel.max);
   rebuild();clearCapture();recent=[];
  } else if(id==='gate') {
   state.gateMM=quant(clamp(state.gateMM+P.gatePitchMM*turns,-3,6),.001);recent=[];
  } else if(id==='coarse' || id==='fine') {
   state.frequencyHz=quant(clamp(state.frequencyHz+(id==='coarse'?5:.1)*turns,3,80),.01);recent=[];
  } else if(id==='drive') {state.drive=quant(clamp(state.drive+.02*turns,.02,.25),.001);recent=[];}
  else if(id==='cursorA' || id==='cursorB') {
   const key=id==='cursorA'?'cursorAS':'cursorBS';state[key]=quant(clamp(state[key]+.01*turns,0,1-1/P.photoSampleHz),.0001);
  } else return false;
  return true;
 }
 function press(id) {
  active();
  if(id==='power') {state.power=!state.power;recent=[];if(!state.power) {state.excite=false;clearCapture();}}
  else if(id==='measure') {
   if(transferring()) return false;
   state.measuring=!state.measuring;state.excite=false;
   for(const id of Object.keys(state.jaws)) state.jaws[id]=P.jaws[id].max;
   motion=modes.map(()=>({q:0,v:0}));state.beamDeflectionMM.fill(0);
   state.massSettledS=0;scaleMass=0;recent=[];clearCapture();
  } else if(id==='load') {
   if(!state.measuring || transferring()) return false;
   // The service fork supports the sleeve while two split halves travel sideways.
   state.loadTarget=state.mounted?0:1;state.excite=false;recent=[];clearCapture();
  } else if(id==='excite') {
   if(!state.power || state.measuring || transferring()) return false;
   state.excite=!state.excite;recent=[];
  } else if(id==='capture') {
   if(!state.power || state.measuring || transferring()) return false;
   captured=[adc()];state.scopeTrace=[{t:0,value:captured[0]}];
   state.captureStatus='recording';state.captureCount=1;adcUntil=1/P.photoSampleHz;
  } else if(id==='time') {
   state.timeSpanS=state.timeSpanS===.5?1:state.timeSpanS===1?.25:.5;
  } else return false;
  return true;
 }
 function advanceMotion(dt) {
  const omega=2*Math.PI*state.frequencyHz;
  const driven=state.power&&state.excite&&!state.measuring&&!transferring();
  if(!state.measuring) motion=motion.map((v,i)=>forcedStep(v.q,v.v,modes[i].omega,zeta,
   driven?state.drive*.001*gains[i]:0,omega,phase,dt));
  phase=(phase+omega*dt)%(2*Math.PI);state.t+=dt;
  if(!state.measuring) {
   state.massSettledS+=dt;
   const reaction=EI/L**3*motion.reduce((s,v,i)=>s+v.q*shears[i],0);
   const total=specimen.massG+(state.mounted?collarMassG:0)+reaction/G0*1000;
   scaleMass=total+(scaleMass-total)*Math.exp(-dt/.30);
  }
 }
 function sample() {
  const v=adc();recent.push(v);if(recent.length>1024) recent.shift();
  if(state.captureStatus==='recording') {
   captured.push(v);state.captureCount=captured.length;
   if((captured.length-1)%2===0) state.scopeTrace.push({t:(captured.length-1)/P.photoSampleHz,value:v});
   if(captured.length>=P.photoSampleHz*P.photoRecordS) state.captureStatus='held';
  }
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');
  let left=seconds;
  // Exact propagation can skip unobserved old history, but never a requested capture.
  if(left>2 && !transferring() && state.captureStatus!=='recording') {
   advanceMotion(left-1);left=1;recent=[];
   adcUntil=(Math.floor(state.t*P.photoSampleHz)+1)/P.photoSampleHz-state.t;
   if(adcUntil<1e-10) adcUntil=1/P.photoSampleHz;
  }
  while(left>1e-10) {
   const dt=Math.min(left,adcUntil);left-=dt;advanceMotion(dt);adcUntil-=dt;
   if(transferring()) {
    const sign=Math.sign(state.loadTarget-state.loadProgress);
    state.loadProgress=clamp(state.loadProgress+sign*dt/1.2,0,1);
    if(Math.abs(state.loadTarget-state.loadProgress)<1e-9) {
     state.loadProgress=state.loadTarget;state.mounted=Boolean(state.loadTarget);rebuild();
    }
   }
   if(adcUntil<1e-10) {if(state.power) sample();adcUntil=1/P.photoSampleHz;}
  }
  state.liveTrace=recent.filter((_,i)=>i%2===0).map((v,i)=>({t:2*i/P.photoSampleHz,value:v}));
  state.beamDeflectionMM=state.beamDeflectionMM.map((_,j)=>1000*motion.reduce((s,v,i)=>s+v.q*shapes[i][j],0));
 }
 function read() {
  alive();
  const values=captured.length?captured:recent;
  const readCursor=t=>state.power&&values.length?quant(interpolate(values,t*P.photoSampleHz),.001):null;
  const contact=Object.fromEntries(Object.keys(actual).map(id=>[id,state.measuring&&Math.abs(state.jaws[id]-actual[id])<1e-7]));
  const mean=recent.length?recent.reduce((s,v)=>s+v,0)/recent.length:adc();
  const pp=recent.length?Math.max(...recent)-Math.min(...recent):0;
  return {power:state.power,measuring:state.measuring,excite:state.excite,mounted:state.mounted,transferring:transferring(),
   lengthMM:quant(state.jaws.length,.1),diameterMM:quant(state.jaws.diameter,.01),contact,
   positionMM:quant(state.positionMM,.1),gateMM:state.gateMM,drive:state.drive,rootFixture:state.rootFixture,
   frequencyHz:state.power?state.frequencyHz:null,voltageV:state.power?adc():null,
   meanVoltageV:state.power?quant(mean,.001):null,peakToPeakV:state.power?quant(pp,.001):null,
   clipped:recent.some(v=>v<=.001||v>=4.999),
   massG:state.measuring?null:quant(scaleMass,.01),
   massStable:!state.measuring&&!state.excite&&state.massSettledS>=3&&!transferring(),
   captureStatus:state.captureStatus,captureCount:state.captureCount,timeSpanS:state.timeSpanS,
   cursorAS:state.cursorAS,cursorBS:state.cursorBS,voltageA:readCursor(state.cursorAS),voltageB:readCursor(state.cursorBS),
   deltaMS:quant((state.cursorBS-state.cursorAS)*1000,.1)};
 }
 function answer(a) {
  active();keys(a,['action','modulus'],'answer');if(a.action!=='answer') throw Error('Invalid action');
  const modulus=number(a.modulus,-Number.MAX_VALUE,Number.MAX_VALUE,'modulus'),correct=Math.abs(modulus-E)<=P.tolerance*E;
  state.result={correct,score:correct?1:0,submitted:{modulus},checks:{modulus:correct}};
  state.phase=correct?'success':'failed';return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,pick:()=>false,move:()=>false,rotate:()=>false,
  release:()=>false,destroy(){destroyed=true;}};
}
