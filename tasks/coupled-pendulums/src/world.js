import {common,keys,number} from '../shared/validate.js';
import {G,layoutFor,inertia,massMoment} from './geometry.js';
import {rad,clamp,quantize,rk4,applyStops,opticalSignals,axialAssembly,springGeometry,interferometerSignals} from './physics.js';

export function createWorld(config) {
 const seed=common(config,'coupled-pendulums');
 const instrument=keys(config.instrument??{},['variant','lengthRatioB','massRatioB','armOffsetMm','depthOffsetMm'],'instrument');
 const variant=instrument.variant??(seed%2?'bench':'module');
 if(!['bench','module'].includes(variant))throw Error('Invalid variant');
 const L=layoutFor(variant);
 const ratio=number(instrument.lengthRatioB??1,.84,1.08,'lengthRatioB');
 const massRatio=number(instrument.massRatioB??1,.7,1.8,'massRatioB');
 const armOffset=number(instrument.armOffsetMm??0,-35,35,'armOffsetMm');
 const depth=number(instrument.depthOffsetMm??0,0,90,'depthOffsetMm');
 const LB={...L,length:L.length*ratio,bobMass:L.bobMass*massRatio};
 const maxArm=Math.min(L.arm.max,L.length-L.bobRadius-12,LB.length-LB.bobRadius-12-armOffset);
 const initial=keys(config.initial??{},['armMm','angleA','angleB','velocityA','velocityB','running','connected'],'initial');
 const num=(key,def,lo,hi)=>initial[key]===undefined?def:number(initial[key],lo,hi,'initial.'+key);
 const bool=(key,def)=>{const v=initial[key]===undefined?def:initial[key];if(typeof v!=='boolean')throw Error('Invalid initial.'+key);return v;};
 const armMm=num('armMm',Math.min(L.arm.initial,maxArm),L.arm.min,maxArm);
 const angleA=num('angleA',4,G.angle.min,G.angle.max),angleB=num('angleB',0,G.angle.min,G.angle.max);
 const velocityA=num('velocityA',0,-16,16),velocityB=num('velocityB',0,-16,16);
 const running=bool('running',false),connected=bool('connected',true);
 if(!running&&(velocityA!==0||velocityB!==0))throw Error('Held pendulums cannot have initial velocity');
 let randomState=seed>>>0;
 function random() {
  randomState=(randomState+0x6d2b79f5)>>>0;let x=randomState;
  x=Math.imul(x^(x>>>15),x|1);x^=x+Math.imul(x^(x>>>7),x|61);
  return ((x^(x>>>14))>>>0)/4294967296;
 }
 // Specimen and electronics parameters stay private. Their effects have raw references.
 const stiffness=.65+.80*random(),damping=.004+.005*random(),dampingB=.005+.008*random();
 const clockScale=1.025+.015*random(),clockPhase=random();
 const sensor={gainA:48+8*random(),gainB:44+8*random(),mixAB:.10+.08*random(),mixBA:-.16+.06*random(),
  zeroA:.22+.2*random(),zeroB:-.28-.12*random(),driftA:.10,driftB:.08};
 const relaxationStiffness=4.5+1.5*random(),relaxationTime=.55+.25*random();
 const fringe={...sensor,gainA:1.4+.4*random(),gainB:1.3+.4*random(),phase:2*Math.PI*random(),pitch:G.fringePitchMm/1000};
 const state={phase:'active',action_index:0,clicks:[],result:null,variant,t:0,elapsed:0,
  armMm,armDrive:armMm,armOffset,depth,armMax:maxArm,angleA,angleB,running,connected,loadCount:0,
  brakeA:false,brakeB:false,y:[rad(angleA),rad(angleB),rad(velocityA),rad(velocityB),0],
  contacts:0,source:0,spanIndex:1,rangeIndex:2,cursor:0,acquiring:false,
  scopeDuration:0,notice:running?'RUN':'HELD'};
 Object.defineProperty(state,'scopeBuffer',{value:[],writable:true,enumerable:false});
 Object.defineProperty(state,'mountTravelMm',{value:0,writable:true,enumerable:false});
 Object.defineProperty(state,'geometryB',{value:LB,enumerable:false});
 let destroyed=false,captureStart=0,nextSample=0;
 function alive(){if(destroyed)throw Error('World destroyed');}
 function active(){alive();if(state.phase!=='active')throw Error('Session ended');}
 const parameters=()=>({inertia:inertia(L),massMoment:massMoment(L),gravity:G.g,
  arm:state.armMm/1000,armB:(state.armMm+armOffset)/1000,inertiaB:inertia(LB),massMomentB:massMoment(LB),
  separation:L.separation/1000,depth:depth/1000,stiffness:state.connected?stiffness:0,
  cubic:state.connected?G.cubic:0,connected:state.connected,mountStiffness:G.mountStiffness,mountTravel:G.mountTravelMm/1000,
  relaxationStiffness,relaxationTime,damping,dampingB,brakeA:state.brakeA,brakeB:state.brakeB});
 function updateAssembly() {
  const p=parameters(),s=springGeometry(state.y[0],state.y[1],p);
  const a=axialAssembly(s.extension,state.y[4],p);
  // The pan's moving pulley applies half its weight to each termination.
  state.mountTravelMm=state.connected?a.u*1000:state.loadCount*G.foilMassG*G.g/G.mountStiffness/2;
  state.mountContact=!!a.contact;
 }
 updateAssembly();
 function sample(stamp) {
  let [a,b]=state.y;
  if(state.source===1)a=b=0;
  if(state.source===2||state.source===3){a=rad(state.source===2?1:-1);b=0;}
  if(state.source===4||state.source===5){a=0;b=rad(state.source===4?1:-1);}
  let v=opticalSignals(a,b,state.t,sensor);
  if(state.source===6) {
   v.A=v.darkA+1.6*Math.sin(2*Math.PI*(state.t+clockPhase));
   v.B=v.darkB+1.6*Math.cos(2*Math.PI*(state.t+clockPhase));
  }
  if(state.source>=7) {
   const p=parameters(),e=springGeometry(a,b,p).extension;
   const travel=state.source===7?(state.connected?axialAssembly(e,state.y[4],p).u:state.mountTravelMm/1000):
    (state.source-8)*G.fringePitchMm/4000;
   v=interferometerSignals(travel,state.t,fringe);
  }
  const adc=x=>quantize(clamp(x+(2*random()-1)*.0025,-8.192,8.190),G.voltageResolution);
  state.scopeBuffer.push({t:quantize(stamp,G.sampleInterval),A:adc(v.A),B:adc(v.B),
   darkA:adc(v.darkA),darkB:adc(v.darkB)});
  state.scopeDuration=quantize(stamp,G.sampleInterval);
 }
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  if(id==='load') {
   if(state.running||state.connected){state.notice='HELD';return false;}
   state.loadCount=clamp(state.loadCount+Math.round(turns*10),0,G.loadMax);
   updateAssembly();return true;
  }
  if(['source','span','range'].includes(id)) {
   if(state.acquiring){state.notice='ACQUIRING';return false;}
   const key={source:'source',span:'spanIndex',range:'rangeIndex'}[id];
   const count={source:G.sources.length,span:G.scopeSpans.length,range:G.scopeRanges.length}[id];
   const value=clamp(state[key]+Math.round(turns*10),0,count-1);
   if(value!==state[key]&&id!=='range') {
    state.scopeBuffer=[];state.scopeDuration=0;state.cursor=0;state.notice='NO RECORD';
   }
   state[key]=value;return true;
  }
  if(id==='cursor') {
   state.cursor=quantize(clamp(state.cursor+turns*G.cursorPitch,0,G.scopeSpans[state.spanIndex]),G.cursorResolution);
   return true;
  }
  if(!['angleA','angleB','arm'].includes(id))return false;
  if(state.running){state.notice='LATCH FIRST';return false;}
  if(id==='arm') {
   state.armDrive=clamp(state.armDrive+turns*G.armPitch,L.arm.min-G.armBacklash/2,maxArm+G.armBacklash/2);
   state.armMm=clamp(state.armMm,state.armDrive-G.armBacklash/2,state.armDrive+G.armBacklash/2);
   state.armMm=clamp(state.armMm,L.arm.min,maxArm);
  }
  else state[id]=clamp(state[id]+turns*G.angle.pitch,G.angle.min,G.angle.max);
  state.y=[rad(state.angleA),rad(state.angleB),0,0,state.y[4]];updateAssembly();state.notice='HELD';return true;
 }
 function press(id) {
  active();
  if(id==='latch') {
   state.running=false;state.y=[rad(state.angleA),rad(state.angleB),0,0,state.y[4]];state.contacts=0;state.notice='HELD';
  } else if(id==='release') {
   if(state.running)return false;
   state.running=true;state.elapsed=0;state.notice='RUN';
  } else if(id==='coupling'||id==='brakeA'||id==='brakeB') {
   if(state.running){state.notice='LATCH FIRST';return false;}
   if(id==='coupling') {
    if(state.loadCount)return false;
    state.connected=!state.connected;
   } else state[id]=!state[id];
  } else if(id==='armScope') {
   state.scopeBuffer=[];state.scopeDuration=0;state.acquiring=true;
   captureStart=state.t;nextSample=G.sampleInterval;sample(0);state.notice='ACQUIRING';
  } else if(id==='stopScope') {state.acquiring=false;state.notice='HOLD';}
  else return false;
  updateAssembly();
  return true;
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');
  const end=state.t+seconds,p=parameters(),held={...p,brakeA:true,brakeB:true};
  while(state.t<end-1e-10) {
   const remaining=state.acquiring?captureStart+nextSample/clockScale-state.t:Infinity;
   const dt=Math.min(G.integrationStep,end-state.t,Math.max(0,remaining));
   if(dt>1e-10) {
    if(state.running) {
     const contact=applyStops(rk4(state.y,dt,p),rad(G.angle.stop));
     state.y=contact.y;state.contacts+=contact.contacts;state.elapsed+=dt;
    } else state.y=rk4(state.y,dt,held);
    state.t+=dt;
   }
   if(state.acquiring&&state.t>=captureStart+nextSample/clockScale-1e-10) {
    sample(nextSample);nextSample+=G.sampleInterval;
    if(state.scopeDuration>=G.scopeSpans[state.spanIndex]){state.acquiring=false;state.notice='HOLD';}
   }
  }
  updateAssembly();
  if(state.contacts)state.notice='STOP CONTACT';
  else if(state.mountContact)state.notice='MOUNT CONTACT';
 }
 function read() {
  alive();
  const index=Math.round(state.cursor/G.sampleInterval),r=state.scopeBuffer[index];
  return {xAmm:quantize(L.pivots[0][0]-L.frame.left,.1),xBmm:quantize(L.pivots[1][0]-L.frame.left,.1),
   yAmm:20,yBmm:quantize(20+depth,.1),foilMassG:G.foilMassG,referenceStepMm:G.fringePitchMm/4,
   loadCount:state.loadCount,armMm:quantize(state.armMm,G.armResolution),
   armBMm:quantize(state.armMm+armOffset,G.armResolution),setA:quantize(state.angleA,.01),setB:quantize(state.angleB,.01),
   running:state.running,connected:state.connected,brakeA:state.brakeA,brakeB:state.brakeB,
   source:G.sources[state.source],spanS:G.scopeSpans[state.spanIndex],voltsPerDiv:G.scopeRanges[state.rangeIndex],
   cursorS:state.cursor,voltageA:r?.A??null,voltageB:r?.B??null,darkA:r?.darkA??null,darkB:r?.darkB??null,
   acquiring:state.acquiring,recordedS:state.scopeDuration,contacts:state.contacts,notice:state.notice};
 }
 function answer(action) {
  active();keys(action,['action','stiffness'],'answer');
  if(action.action!=='answer')throw Error('Invalid answer action');
  const estimate=number(action.stiffness,-Number.MAX_VALUE,Number.MAX_VALUE,'stiffness');
  const correct=Math.abs(estimate-stiffness)<=Math.max(G.tolerance.absolute,G.tolerance.relative*stiffness);
  state.result={correct,submitted:{stiffness:estimate},checks:{stiffness:correct}};
  state.phase=correct?'success':'failed';return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
