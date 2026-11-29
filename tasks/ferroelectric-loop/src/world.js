import {common,keys,number,integer} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp,quantize,makeMaterial,createDynamics,drive,loopIntercepts} from './physics.js';
import {sampleInputs,displaySample,traceStatus} from './recorder.js';
import {CONDITIONING,createConditioner,advanceConditioner,advanceCalibration,recordedOutput} from './conditioning.js';

export function createWorld(config) {
 const seed=common(config,'ferroelectric-loop');
 const instrument=keys(config.instrument??{},['variant'],'instrument');
 const variant=instrument.variant??(seed%2?'bench':'module');
 if(!['bench','module'].includes(variant))throw Error('Invalid instrument.variant');
 const ini=keys(config.initial??{},['amplitudeV','frequencyHz','power','ground','hold','xScale','yScale','xOffsetV','yOffsetV','cursor','polarity'],'initial');
 const n=(key,def,lo,hi)=>ini[key]===undefined?def:number(ini[key],lo,hi,'initial.'+key);
 const b=(key,def)=>{
  if(ini[key]!==undefined && typeof ini[key]!=='boolean')throw Error('Invalid initial.'+key);
  return ini[key]??def;
 };
 let rng=seed>>>0;
 const random=()=>{
  rng=(rng+0x6d2b79f5)>>>0;let x=rng;
  x=Math.imul(x^(x>>>15),x|1);x^=x+Math.imul(x^(x>>>7),x|61);
  return ((x^(x>>>14))>>>0)/4294967296;
 };
 // These are printed on the specimen carrier and on the actual Cs body.
 const engraving={areaMM2:[12.57,16,19.63][Math.floor(random()*3)],
  thicknessMM:.30+.02*Math.floor(random()*8),seriesUF:variant==='bench'?1:.68,divider:G.divider};
 const specimen={areaM2:engraving.areaMM2*1e-6,thicknessM:engraving.thicknessMM*1e-3,seriesF:engraving.seriesUF*1e-6};
 const median=(2.1+1.2*random())*1e5;
 const material=makeMaterial({Ps:.19+.09*random(),median,spread:.38*median,
  disorder:.86*median,bias:(random()-.5)*.22e5,epsilon:850+600*random(),tau:.00045+.00025*random()});
 // Input zero errors are not given to the reference. They must be observed
 // with the grounded-input dot and nulled using the two real trim controls.
 const offsetX=n('xOffsetV',quantize((random()-.5)*.30,.001),-.4,.4);
 const offsetY=n('yOffsetV',quantize((random()-.5)*.60,.001),-.8,.8);
 const polarity=integer(n('polarity',0,-1,1),-1,1,'initial.polarity');
 const xScale=n('xScale',.5,.5,2),yScale=n('yScale',.5,.5,5);
 if(!G.xScales.includes(xScale)||!G.yScales.includes(yScale))throw Error('Invalid initial scale');
 const state={phase:'active',action_index:0,clicks:[],result:null,variant,
  t:0,power:b('power',true),ground:b('ground',false),hold:b('hold',false),
  amplitudeV:quantize(n('amplitudeV',70,0,420),.1),frequencyHz:quantize(n('frequencyHz',5,1,50),.1),
  trimX:0,trimY:0,cursor:integer(n('cursor',0,0,512),0,512,'initial.cursor'),
  xScale,yScale,engraving,calibration:false,calibrationAxis:'both',trace:[],sweeps:0,traceReady:false,clipped:false,
  acquisition:{amplitudeV:null,frequencyHz:null,ground:false,calibration:false,xScale:null,yScale:null}};
 const dyn=createDynamics(material,specimen,polarity);
 const bridgeInput=x=>({X:x.sampleV/G.divider,Y:x.capacitorV});
 const conditioner=createConditioner(bridgeInput(dyn));
 // Extra draws occur only after the unchanged specimen and target draws.
 conditioner.cross=[.30+.12*random(),-.36-.10*random()];
 let rawTrace=[],partial=[],tick=0,destroyed=false;
 const phaseStep=2*Math.PI/G.intervals;

 // Grading is a separate saturated periodic-loop experiment, not a lookup of
 // Ps or the threshold median. Spatially biased domains lower Pr below Ps;
 // dielectric D and finite-rate switching also shift Ec.
 const canonical=createDynamics(material,specimen),major=[];
 drive(canonical,material,specimen,{amplitudeV:G.referenceAmplitudeV,frequencyHz:G.referenceHz},.8,x=>{
  if(x.t>.6)major.push({E:x.E,D:x.D});
 });
 const target=loopIntercepts(major);
 if(!Number.isFinite(target.Pr)||!Number.isFinite(target.Ec))throw Error('Unresolved major loop');

 const alive=()=>{if(destroyed)throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active')throw Error('Session ended');};
 function refresh() {
  state.trace=rawTrace.map(p=>displaySample(p,state.trimX,state.trimY));
  state.traceReady=rawTrace.length===G.intervals+1;
  Object.assign(state,traceStatus(state.trace,state.xScale,state.yScale));
 }
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  const control={amplitude:['amplitudeV',G.amplitude],frequency:['frequencyHz',G.frequency],
   trimX:['trimX',G.trimX],trimY:['trimY',G.trimY],cursor:['cursor',G.cursor]}[id];
  if(!control)return false;
  const [key,r]=control;
  state[key]=quantize(clamp(state[key]+turns*r.pitch,r.min,r.max),key==='cursor'?1:(r.quantum??.001));
  refresh();return true;
 }
 function press(id) {
  active();
  if(['power','ground','hold'].includes(id)){
   state[id]=!state[id];
   if(id==='ground'){
    // The scope input mux changes, not the driven sample. Reject the partial
    // sweep straddling this switch; HOLD keeps the already captured waveform.
    partial=[];
    if(!state.hold)rawTrace=[];
   }
  }
  else if(id==='calibrationAxis'){
   state.calibrationAxis=['both','x','y'][(['both','x','y'].indexOf(state.calibrationAxis)+1)%3];partial=[];if(!state.hold)rawTrace=[];
  }
  else if(id==='calibration'){
   state.calibration=!state.calibration;
   partial=[];
   if(!state.hold)rawTrace=[];
  }
  else if(id==='xScale'||id==='yScale'){
   const scales=id==='xScale'?G.xScales:G.yScales;
   state[id]=scales[(scales.indexOf(state[id])+1)%scales.length];
   // Preserve the last complete capture, but do not splice different gains
   // into one acquired period. A held overload remains in stored voltages.
   partial=[];
  }else return false;
  refresh();return true;
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');
  // The isolated input selector chooses the bridge or the CAL standard.
  // Scope GND is downstream; neither switch resets RC or material history.
  let previousPhase=dyn.drivePhase,previousBridge=bridgeInput(dyn);
  drive(dyn,material,specimen,{amplitudeV:state.power?state.amplitudeV:0,frequencyHz:state.frequencyHz},seconds,(x,previousT)=>{
   const nextBridge=bridgeInput(x),phase=x.drivePhase,dt=x.t-previousT;
   // advanceConditioner replaces (never mutates) its state vector, so this
   // snapshot can be propagated to an ADC clock instant without altering the
   // continuously evolving circuit. Do not interpolate *log output* across a
   // calibration edge: the ADC samples the actual instantaneous output state.
   const before={...conditioner};
   if(state.calibration)advanceCalibration(conditioner,previousPhase,phase,dt,CONDITIONING.calibrationV,state.calibrationAxis);
   else advanceConditioner(conditioner,previousBridge,nextBridge,dt);
   while(tick*phaseStep<=phase+1e-10){
    const f=clamp((tick*phaseStep-previousPhase)/(phase-previousPhase),0,1);
    let input={X:0,Y:0};
    if(!state.ground){
     let at=conditioner;
     if(f<1-1e-12){
      at={...before};
      if(f>1e-12){
       if(state.calibration)advanceCalibration(at,previousPhase,previousPhase+f*(phase-previousPhase),f*dt,CONDITIONING.calibrationV,state.calibrationAxis);
       else advanceConditioner(at,previousBridge,{X:previousBridge.X+f*(nextBridge.X-previousBridge.X),Y:previousBridge.Y+f*(nextBridge.Y-previousBridge.Y)},f*dt);
      }
     }
     input=recordedOutput(at);
    }
    const p=sampleInputs(input,{xScale:state.xScale,yScale:state.yScale,offsetX,offsetY});
    if(tick>0 && tick%G.intervals===0){
     partial.push(p);
     if(!state.hold && partial.length===G.intervals+1){rawTrace=partial;state.acquisition={amplitudeV:state.power?state.amplitudeV:0,frequencyHz:state.frequencyHz,ground:state.ground,calibration:state.calibration,xScale:state.xScale,yScale:state.yScale};}
     state.sweeps++;partial=[p];
    }else partial.push(p);
    tick++;
   }
   previousPhase=phase;previousBridge=nextBridge;
  });
  state.t=dyn.t;refresh();
 }
 function read() {
  alive();
  const p=state.trace[state.cursor];
  return {power:state.power,ground:state.ground,hold:state.hold,calibration:state.calibration,calibrationAxis:state.calibrationAxis,
   amplitudeV:quantize(state.amplitudeV,.1),frequencyHz:quantize(state.frequencyHz,.1),
   xScale:state.xScale,yScale:state.yScale,cursor:state.cursor,
   X:p?.X??null,Y:p?.Y??null,overX:p?.overX??false,overY:p?.overY??false,
   ready:state.traceReady,clipped:state.clipped,
   overrangeX:state.overrangeX,overrangeY:state.overrangeY,viewClipped:state.viewClipped,
   acquisition:{...state.acquisition},engraving:{...engraving},conditioning:structuredClone(CONDITIONING)};
 }
 // Prepared live low-drive state, generated by the same circuit, domain and
 // acquisition evolution as a public wait. No target-dependent pre-drawn loop.
 // After preparation only advance() (the wait action) changes physical time.
 advance(4/state.frequencyHz);
 function answer(a) {
  active();keys(a,['action','Pr','Ec'],'answer');
  if(a.action!=='answer')throw Error('Invalid answer action');
  const Pr=number(a.Pr,-Number.MAX_VALUE,Number.MAX_VALUE,'Pr');
  const Ec=number(a.Ec,-Number.MAX_VALUE,Number.MAX_VALUE,'Ec');
  const checks={Pr:Math.abs(Pr-target.Pr)<=Math.max(G.tolerance.PrAbsolute,G.tolerance.PrRelative*target.Pr),
   Ec:Math.abs(Ec-target.Ec)<=Math.max(G.tolerance.EcAbsolute,G.tolerance.EcRelative*target.Ec)};
  const correct=checks.Pr&&checks.Ec;
  state.result={correct,submitted:{Pr,Ec},checks};state.phase=correct?'success':'failed';
  return structuredClone(state.result);
 }
 refresh();
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
