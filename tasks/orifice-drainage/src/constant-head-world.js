import {common,keys,number} from '../shared/validate.js';
import {CH,chHoleArea,chCapacityM3} from './constant-head-geometry.js';
import {clamp,quantize,jetAtDrop,collection} from './physics.js';
import {headStep,arrive,funnelContactS,missedContactS,collectorFall} from './constant-head-physics.js';
import {createConstantHeadTracker} from './constant-head-audit.js';

export function createConstantHeadWorld(config) {
 const seed=common(config,'orifice-drainage'),instrument=config.instrument??{};
 keys(instrument,['variant'],'instrument');
 if(instrument.variant!=='constant-head')throw Error('Invalid variant');
 const initial=config.initial??{};
 keys(initial,['headMm','gate','feedMlS','pump','catchMassG','timerRunning','elapsedS'],'initial');
 const num=(k,d,lo,hi)=>initial[k]===undefined?d:number(initial[k],lo,hi,'initial.'+k);
 const bool=(k,d)=>{const v=initial[k]===undefined?d:initial[k];if(typeof v!=='boolean')throw Error('Invalid initial.'+k);return v;};
 let randomState=seed>>>0;
 const random=()=>{randomState=(randomState+0x6d2b79f5)>>>0;let x=randomState;x=Math.imul(x^(x>>>15),x|1);x^=x+Math.imul(x^(x>>>7),x|61);return ((x^(x>>>14))>>>0)/4294967296;};
 // Specimen properties remain closure-private, never in calibration or read().
 const cd=.57+.12*random(),cv=.94+.05*random();
 const R=CH.receiver,C=CH.capture,a=chHoleArea();
 const state={variant:'constant-head',phase:'active',action_index:0,clicks:[],result:null,t:0,
  headM:num('headMm',160,0,CH.headMaxMm)/1000,gate:num('gate',0,0,1),
  feedMlS:num('feedMlS',70,0,CH.feedMaxMlS),pump:bool('pump',false),
  timerRunning:bool('timerRunning',false),timerS:num('elapsedS',0,0,9999),
  catchM3:num('catchMassG',0,0,chCapacityM3()*CH.rho*1000)/(CH.rho*1000),
  tareG:R.dryG,balanceG:0,flight:[],collectionFlight:[],jet:null,
  suppliedM3:0,outflowM3:0,sourceOverflowM3:0,bypassedM3:0,spilledM3:0,emptiedM3:0};
 state.diverterAngleDeg=state.timerRunning?-CH.splitter.angleDeg:CH.splitter.angleDeg;
 state.balanceG=R.dryG+state.catchM3*CH.rho*1000;
 state.initialWaterM3=CH.areaM2*(state.headM+.025)+state.catchM3;
 const tracker=createConstantHeadTracker();state.clearanceReport=tracker.report;
 let destroyed=false;
 const alive=()=>{if(destroyed)throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active')throw Error('Session ended');};
 const jet=h=>jetAtDrop(h,a,cd,cv,state.gate,(CH.nozzle[2]-C.rimZ)/1000);
 function refresh() {
  const j=jet(state.headM);
  state.jet={...j,...collection(j,C.center[0]-CH.nozzle[0],C.width,C.depth)};
  tracker.recordMotion(state);
 }
 const setCollect=on=>{state.timerRunning=on;state.diverterAngleDeg=on?-CH.splitter.angleDeg:CH.splitter.angleDeg;};
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  if(id==='gate')state.gate=clamp(state.gate+turns*CH.gatePitch,0,1);
  else if(id==='feed')state.feedMlS=clamp(state.feedMlS+turns*CH.feedPitchMlS,0,CH.feedMaxMlS);
  else return false;
  refresh();return true;
 }
 function press(id) {
  active();
  if(id==='timer')setCollect(!state.timerRunning); // real two-stop flap + clock cam
  else {
   if(!CH.buttonIds.includes(id))return false;
   tracker.recordButton(id,1);tracker.recordButton(id,0);
   if(id==='pump')state.pump=!state.pump;
   if(id==='reset'){setCollect(false);state.timerS=0;}
   if(id==='tare')state.tareG=quantize(state.balanceG,CH.massResolutionG);
   if(id==='empty') {
    if(state.timerRunning||state.collectionFlight.length)return false;
    state.emptiedM3+=state.catchM3;state.catchM3=0;
   }
  }
  tracker.recordLevels(state);refresh();return true;
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');
  const n=Math.ceil(seconds/.01),dt=n?seconds/n:0;
  for(let i=0;i<n;i++) {
   const end=state.t+dt,startHead=state.headM;
   const p=headStep(startHead,dt,state.pump?state.feedMlS*1e-6:0,cd,state.gate);
   state.headM=p.headM;state.suppliedM3+=p.feedM3;
   state.outflowM3+=p.outflowM3;state.sourceOverflowM3+=p.overflowM3;
   if(p.outflowM3>0) {
    const j=jet((startHead+state.headM)/2),hit=collection(j,C.center[0]-CH.nozzle[0],C.width,C.depth);
    // Missed rim fractions drain via the fixed waste apron (or miss the bench
    // apparatus entirely), never through the weighed branch.
    for(const [captured,fraction] of [[true,hit.fraction],[false,1-hit.fraction]])if(fraction>0) {
     const impactS=captured?funnelContactS(j.vx):missedContactS(j.vx);
     const delayS=impactS+(captured?CH.funnelTransitS:0);
     state.flight.push({...j,flowM3s:j.flowM3s*fraction,captured,impactS,delayS,
      startS:state.t+delayS,endS:end+delayS,volumeM3:p.outflowM3*fraction});
    }
   }
   state.flight=arrive(state.flight,end,parcel=>{
    if(!parcel.captured){state.spilledM3+=parcel.volumeM3;return;}
    if(state.timerRunning) {
     const fall=collectorFall(state.catchM3,parcel.volumeM3/(parcel.endS-parcel.startS));
     state.collectionFlight.push({...fall,startS:parcel.startS+fall.flightS,endS:parcel.endS+fall.flightS,volumeM3:parcel.volumeM3});
    } else state.bypassedM3+=parcel.volumeM3;
   });
   let impactG=0;
   state.collectionFlight=arrive(state.collectionFlight,end,parcel=>{
    const stored=Math.min(parcel.volumeM3,Math.max(0,chCapacityM3()-state.catchM3));
    state.catchM3+=stored;state.spilledM3+=parcel.volumeM3-stored;
    impactG+=parcel.volumeM3/dt*CH.rho*1000*parcel.impactMS/CH.g;
   });
   const target=R.dryG+state.catchM3*CH.rho*1000+impactG;
   state.balanceG=target+(state.balanceG-target)*Math.exp(-dt/.25);
   if(state.timerRunning)state.timerS+=dt;
   state.t=end;tracker.recordLevels(state);
  }
  refresh();
 }
 function read() {
  alive();
  return {headMm:quantize(state.headM*1000,CH.headResolutionMm),massG:quantize(state.balanceG-state.tareG,CH.massResolutionG),
   elapsedS:quantize(state.timerS,CH.timeResolutionS),gatePercent:quantize(state.gate*100,.1),
   feedMlS:quantize(state.feedMlS,.1),pump:state.pump,timerRunning:state.timerRunning,
   overflowing:state.headM*1000>CH.crestMm+.05,overload:state.balanceG>5000,
   calibration:{holeMm:CH.holeMm,areaCm2:CH.areaM2*1e4,rho:CH.rho,g:CH.g,crestMm:CH.crestMm,
    dropMm:CH.nozzle[2]-C.rimZ,receiverWidthMm:C.width}};
 }
 function answer(action) {
  active();keys(action,['action','coefficient'],'answer');if(action.action!=='answer')throw Error('Invalid answer action');
  const coefficient=number(action.coefficient,-Number.MAX_VALUE,Number.MAX_VALUE,'coefficient');
  const ok=Math.abs(coefficient-cd)<=CH.coefficientTolerance;
  state.result={correct:ok,submitted:{coefficient},checks:{coefficient:ok}};state.phase=ok?'success':'failed';
  return structuredClone(state.result);
 }
 function physicsReport() {
  alive();const r=structuredClone(tracker.report);
  r.current_max_penetration=Math.max(0,...Object.values(r.current_clearance_mm).map(x=>-x));return r;
 }
 tracker.recordLevels(state);refresh();
 return {state,turn,press,advance,read,answer,physicsReport,destroy(){destroyed=true;}};
}
