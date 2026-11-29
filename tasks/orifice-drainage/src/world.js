import {common,keys,number} from '../shared/validate.js';
import {G,MECH,layout,holeArea,collectorCapacityM3,createClearanceTracker} from './geometry.js';
import {clamp,quantize,drainStep,jetAtDrop,collection} from './physics.js';
import {createAperture,sealed} from './aperture.js';
import {createApertureFixtureAudit} from './aperture-audit.js';

export function createWorld(config) {
 const seed=common(config,'orifice-drainage');
 const instrument=config.instrument??{};
 keys(instrument,['variant'],'instrument');
 const variant=instrument.variant??(seed%2?'bench':'module');
 if(!['bench','module'].includes(variant))throw Error('Invalid variant');
 const L=layout(variant), C=G.collector;
 const aperture=variant==='bench'?createAperture(seed):null;
 const diameterMm=aperture?aperture.state.diameterMm:L.holeMm;
 const a=aperture?Math.PI*(diameterMm/2000)**2:holeArea(variant);
 const initial=config.initial??{};
 keys(initial,['headMm','gate','carriageMm','catchMassG','pump','timerRunning','elapsedS'],'initial');
 const num=(k,d,lo,hi)=>initial[k]===undefined?d:number(initial[k],lo,hi,'initial.'+k);
 const bool=(k,d)=>{const v=initial[k]===undefined?d:initial[k];if(typeof v!=='boolean')throw Error('Invalid initial.'+k);return v;};
 let randomState=seed>>>0;
 const random=()=>{
  randomState=(randomState+0x6d2b79f5)>>>0;let x=randomState;
  x=Math.imul(x^(x>>>15),x|1);x^=x+Math.imul(x^(x>>>7),x|61);
  return ((x^(x>>>14))>>>0)/4294967296;
 };
 // Specimen properties never leave this closure. No answer value in read().
 const cd=.57+.12*random(),cv=.94+.05*random();
 const dryG=variant==='bench'?580:420;
 const state={phase:'active',action_index:0,clicks:[],result:null,variant,
  t:0,headM:num('headMm',L.initialHeadMm,0,L.headMaxMm)/1000,
  gate:num('gate',0,0,1),carriageMm:num('carriageMm',L.initialCarriageMm,G.railMinMm,G.railMaxMm),
  catchM3:num('catchMassG',0,0,collectorCapacityM3()*G.rho*1000)/(G.rho*1000),
  pump:bool('pump',false),timerRunning:bool('timerRunning',false),timerS:num('elapsedS',0,0,9999),
  tareG:dryG,balanceG:0,flight:[],jet:null,
  suppliedM3:0,outflowM3:0,spilledM3:0,sourceOverflowM3:0,emptiedM3:0};
 state.balanceG=dryG+state.catchM3*G.rho*1000;
 // Include the rendered 25 mm sump below the hole; it is not drainable head.
 state.initialWaterM3=L.areaM2*(state.headM+.025)+state.catchM3;
 if(aperture)state.aperture=aperture.state;
 const clearance=createClearanceTracker(variant,diameterMm);
 state.clearanceReport=clearance.report;
 if(aperture)state.apertureReport=aperture.audit();
 const recordFixture=aperture?createApertureFixtureAudit(state.apertureReport,L):null;
 clearance.recordLevels(state);
 let destroyed=false;
 const alive=()=>{if(destroyed)throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active')throw Error('Session ended');};
 const jet=h=>jetAtDrop(h,a,cd,cv,state.gate,(L.nozzle[2]-C.rimZ)/1000);
 function refresh() {
  clearance.recordMotion(state);
  if(recordFixture)recordFixture(aperture.state,state.carriageMm);
  const j=jet(state.headM);
  state.jet={...j,...collection(j,state.carriageMm,C.innerWidth,C.innerDepth),
   exitRadiusM:j.vx>0?Math.sqrt(j.flowM3s/(Math.PI*j.vx)):0};
 }
 refresh();
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  if(id==='gate') {
   // The manual seat collar carries the shutter's mechanical lock pin.
   if(!aperture||sealed(aperture.state))state.gate=clamp(state.gate+turns*G.gatePitch,0,1);
  } else if(id==='carriage')state.carriageMm=clamp(state.carriageMm+turns*G.carriagePitchMm,G.railMinMm,G.railMaxMm);
  else if(!aperture?.turn(id,turns,state.gate))return false;
  refresh();return true;
 }
 function press(id) {
  active();
  if(!['pump','timer','reset','tare','empty'].includes(id))return false;
  // A momentary push traverses the real button stroke, then springs back.
  clearance.recordButton(id,MECH.buttonStrokeMm);clearance.recordButton(id,0);
  if(id==='pump')state.pump=!state.pump;
  else if(id==='timer')state.timerRunning=!state.timerRunning;
  else if(id==='reset'){state.timerRunning=false;state.timerS=0;}
  else if(id==='tare')state.tareG=quantize(state.balanceG,G.massResolutionG);
  else if(id==='empty') {
   // Interlocked dump cock: do not move a loaded receiver under a flowing jet.
   if(state.gate>0 || state.flight.length)return false;
   state.emptiedM3+=state.catchM3;state.catchM3=0;clearance.recordLevels(state);
  } else return false;
  return true;
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');
  const steps=Math.ceil(seconds/.02);
  const dt=steps?seconds/steps:0;
  for(let i=0;i<steps;i++) {
   const end=state.t+dt, feed=state.pump?G.pumpM3s*dt:0;
   const hmid=state.headM+feed/(2*L.areaM2);
   const p=drainStep(hmid,dt,L.areaM2,a,cd,state.gate);
   const hnext=p.headM+feed/(2*L.areaM2);
   state.headM=Math.min(L.headMaxMm/1000,hnext);
   state.sourceOverflowM3+=Math.max(0,hnext-state.headM)*L.areaM2;
   state.suppliedM3+=feed;state.outflowM3+=p.volumeM3;
   if(p.volumeM3>1e-16) {
    const j=jet(((Math.sqrt(hmid)+Math.sqrt(p.headM))/2)**2);
    state.flight.push({...j,volumeM3:p.volumeM3,emitS:state.t+dt/2,arrivalS:state.t+dt/2+j.flightS});
   }
   let impactG=0;
   const pending=[];
   for(const parcel of state.flight) {
    if(parcel.arrivalS>end){pending.push(parcel);continue;}
    const hit=collection(parcel,state.carriageMm,C.innerWidth,C.innerDepth);
    const caught=parcel.volumeM3*hit.fraction;
    const stored=Math.min(caught,Math.max(0,collectorCapacityM3()-state.catchM3));
    state.catchM3+=stored;state.spilledM3+=parcel.volumeM3-stored;
    impactG+=caught/dt*G.rho*1000*(G.g*parcel.flightS)/G.g;
   }
   state.flight=pending;
   const target=dryG+state.catchM3*G.rho*1000+impactG;
   state.balanceG=target+(state.balanceG-target)*Math.exp(-dt/.25);
   if(state.timerRunning)state.timerS+=dt;
   state.t=end;
   // Sample both water boundaries at every conservative integration substep.
   clearance.recordLevels(state);
  }
  refresh();
 }
 function read() {
  alive();
  return {
   headMm:quantize(state.headM*1000+18,G.headResolutionMm),
   massG:quantize(state.balanceG-state.tareG,G.massResolutionG),
   elapsedS:quantize(state.timerS,G.timeResolutionS),
   gatePercent:quantize(state.gate*100,.1),
   carriageMm:quantize(state.carriageMm,.1),pump:state.pump,timerRunning:state.timerRunning,
   overload:state.balanceG>5000,
   ...(aperture?{metrology:aperture.read()}:{}),
   calibration:{...(aperture?{aperture:'interchangeable',masterMm:aperture.read().masterMm}:{holeMm:L.holeMm}),areaCm2:quantize(L.areaM2*1e4,.01),rho:G.rho,g:G.g,
    dropMm:L.nozzle[2]-C.rimZ,receiverWidthMm:C.innerWidth}
  };
 }
 function answer(action) {
  active();keys(action,['action','coefficient'],'answer');
  if(action.action!=='answer')throw Error('Invalid answer action');
  const coefficient=number(action.coefficient,-Number.MAX_VALUE,Number.MAX_VALUE,'coefficient');
  const ok=Math.abs(coefficient-cd)<=G.coefficientTolerance;
  state.result={correct:ok,submitted:{coefficient},checks:{coefficient:ok}};
  state.phase=ok?'success':'failed';return structuredClone(state.result);
 }
 function physicsReport() {
  alive();const r=structuredClone(clearance.report);
  if(aperture) {
   const ar=structuredClone(aperture.audit());r.aperture=ar;
   if(ar.max_recorded_penetration>r.max_recorded_penetration){r.max_recorded_penetration=ar.max_recorded_penetration;r.worst_penetration=ar.worst_penetration;}
   Object.assign(r.current_clearance_mm,ar.current_clearance_mm);
  }
  r.current_max_penetration=Math.max(0,...Object.values(r.current_clearance_mm).map(x=>-x));
  return r;
 }
 return {state,turn,press,advance,read,answer,physicsReport,destroy(){destroyed=true;}};
}
