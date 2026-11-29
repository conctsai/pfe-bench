import {common,keys,number} from '../shared/validate.js';
import {G,layoutFor,radians} from './geometry.js';
import {TAU,clamp,quantize,rpmToRad,torque,specimenForSeed,driveStep,
 nutationStep,indexCrossings,createContactRecorder} from './physics.js';

export function createWorld(config) {
 const seed=common(config,'gyroscope-precession');
 const instrument=config.instrument===undefined?{}:config.instrument;
 keys(instrument,['variant'],'instrument');
 const variant=instrument.variant===undefined?(seed%2?'bench':'module'):instrument.variant;
 if(!['bench','module'].includes(variant)) throw Error('Invalid instrument.variant');
 const initial=config.initial===undefined?{}:config.initial;
 keys(initial,['spinRPM','leverMm','power','direction','gateTurns'],'initial');
 const spinSetRPM=quantize(initial.spinRPM===undefined?2400:number(initial.spinRPM,G.spin.min,G.spin.max,'initial.spinRPM'),1);
 const leverMm=quantize(initial.leverMm===undefined?70:number(initial.leverMm,G.lever.min,G.lever.max,'initial.leverMm'),.1);
 const power=initial.power===undefined?false:initial.power;
 if(typeof power!=='boolean') throw Error('Invalid initial.power');
 const direction=initial.direction===undefined?1:initial.direction;
 const gateTurns=initial.gateTurns===undefined?1:initial.gateTurns;
 if(![-1,1].includes(direction)) throw Error('Invalid initial.direction');
 if(!G.timer.turns.includes(gateTurns)) throw Error('Invalid initial.gateTurns');
 const l=layoutFor(variant), specimen=specimenForSeed(seed,variant);
 const contacts=createContactRecorder(variant,specimen);
 const state={phase:'active',action_index:0,clicks:[],result:null,
  variant,t:0,power,locked:true,direction,gateTurns,spinSetRPM,leverMm,
  held:null,notice:'CLAMPED — SET LEVER / SPIN',
  motion:{yawRad:0,tiltRad:0,spinRad:0},
  winding:{speed:spinSetRPM/G.spin.perTurn,lever:leverMm/G.lever.perTurn}};
 let rpm=0,betaRate=0,yaw=0,destroyed=false,freeSince=null;
 let history=[{t:0,deg:0}];
 let timer={status:'idle',start:null,elapsed:0,edges:0};

 const alive=()=>{if(destroyed) throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active') throw Error('Session ended');};
 const sample=()=>contacts.sample(state.leverMm,state.motion.tiltRad);
 const clearTimer=()=>{timer={status:'idle',start:null,elapsed:0,edges:0};};
 function brake() {
  state.locked=true;state.held=null;state.motion.tiltRad=0;betaRate=0;
  freeSince=null;history=[{t:state.t,deg:0}];clearTimer();sample();
 }
 function setLever(value) {
  state.leverMm=quantize(clamp(value,G.lever.min,G.lever.max),.1);
  state.winding.lever=state.leverMm/G.lever.perTurn;
  clearTimer();sample();
 }
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  if(!['lever','speed'].includes(id)) return false;
  if(!state.locked) {state.notice='CLAMP BEFORE ADJUSTMENT';return false;}
  if(id==='lever') setLever(state.leverMm+turns*G.lever.perTurn);
  else {
   state.spinSetRPM=quantize(clamp(state.spinSetRPM+turns*G.spin.perTurn,G.spin.min,G.spin.max),1);
   state.winding.speed=state.spinSetRPM/G.spin.perTurn;clearTimer();
  }
  state.notice='SETTING CHANGED — WAIT FOR READY';return true;
 }
 function press(id) {
  active();
  if(id==='motor') {
   if(!state.locked) brake();
   state.power=!state.power;clearTimer();
   state.notice=state.power?'SPIN SERVO ON':'ELECTRIC BRAKE';
  } else if(id==='clamp') {
   if(!state.locked) {brake();state.notice='YAW / PITCH CLAMPED';}
   else if(!state.power||quantize(Math.abs(rpm),G.spin.resolution)<G.spin.releaseMin) {
    state.notice='RELEASE NEEDS READY AND >=900 rpm';return false;
   } else {
    state.locked=false;state.held=null;state.motion.tiltRad=0;betaRate=0;
    freeSince=state.t;history=[{t:state.t,deg:0}];clearTimer();
    state.notice='FREE — LET NUTATION DECAY';
   }
  } else if(id==='reverse') {
   if(!state.locked||Math.abs(rpm)>60) {state.notice='REVERSE ONLY CLAMPED, <60 rpm';return false;}
   state.direction*=-1;clearTimer();state.notice='SPIN DIRECTION REVERSED';
  } else if(id==='cycles') {
   if(['armed','running'].includes(timer.status)) return false;
   state.gateTurns=G.timer.turns[(G.timer.turns.indexOf(state.gateTurns)+1)%G.timer.turns.length];
   clearTimer();
  } else if(id==='timer') {
   const r=read();
   if(state.locked) {state.notice='ARM NEEDS FREE / SMALL NUTATION';return false;}
   timer={status:'armed',start:null,elapsed:0,edges:0};
   state.notice='ARMED — WAIT FOR INDEX';
  } else return false;
  sample();return true;
 }
 function pick(id) {
  active();
  if(id!=='mass'||!state.locked) return false;
  state.held='mass';return true;
 }
 function move(delta) {
  active();
  if(!Array.isArray(delta)||delta.length!==3||delta.some(x=>!Number.isFinite(x))) throw Error('Invalid displacement');
  if(state.held!=='mass'||!state.locked) return false;
  // A captured slider, not an unconstrained draggable rigid body.
  const [dx,dy,dz]=delta, p=state.motion;
  setLever(state.leverMm+Math.cos(p.tiltRad)*(dx*Math.cos(p.yawRad)+dy*Math.sin(p.yawRad))+dz*Math.sin(p.tiltRad));
  return true;
 }
 function rotate() {active();state.notice='GUIDED CARRIAGE — TRANSLATION ONLY';return false;}
 function release() {active();state.held=null;}
 function gateEdge(t) {
  if(timer.status==='armed') {
   timer.status='running';timer.start=t;timer.edges=0;state.notice='TIMING FULL REVOLUTIONS';
  } else if(timer.status==='running') {
   timer.edges++;
   if(timer.edges===state.gateTurns) {
    timer.elapsed=t-timer.start;timer.status='held';state.notice='TIME HELD — RECORD RPM AND LEVER';
   }
  }
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');
  const end=state.t+seconds;
  while(state.t<end-1e-10) {
   const dt=Math.min(.01,end-state.t),t0=state.t;
   // Signed angular velocity persists through braking and polarity changes.
   // Finite motor torque/friction response to a low-frequency supply ripple.
   // The tachometer observes the evolving spin; the set knob is not a speed.
   const target=state.power?state.direction*state.spinSetRPM*(1+.095*Math.sin(2*Math.PI*(t0+dt/2)/37+specimen.drivePhase)):0;
   const drive=driveStep(rpm,target,dt);
   const midRPM=(rpm+drive.rpm)/2;
   rpm=drive.rpm;
   state.motion.spinRad=(state.motion.spinRad+TAU*drive.turns)%TAU;
   if(!state.locked) {
    const mass=l.massG/1000,r=state.leverMm/1000,m=G.mechanics;
    const collarJ=mass*(3*((m.collarRadius/1000)**2+(m.collarBore/1000)**2)+(m.collarWidth/1000)**2)/12;
    const J=specimen.transverseRotor+l.transverseCarrier+mass*r*r+collarJ+specimen.trimMass*specimen.trimX**2;
    const p=nutationStep(state.motion.tiltRad,betaRate,
     specimen.inertia*rpmToRad(midRPM),J,(torque(mass,r)+torque(specimen.trimMass,specimen.trimX))*Math.cos(state.motion.tiltRad),dt);
    state.motion.tiltRad=clamp(p.beta,-radians(G.tiltLimitDeg),radians(G.tiltLimitDeg));
    betaRate=state.motion.tiltRad===p.beta?p.betaRate:0;
    if(state.motion.tiltRad!==p.beta) {clearTimer();state.notice='PITCH STOP — CLAMP THE GYRO';}
    const nextYaw=yaw+p.yawDelta;
    for(const f of indexCrossings(yaw,nextYaw)) gateEdge(t0+dt*f);
    yaw=nextYaw;state.motion.yawRad=((yaw%TAU)+TAU)%TAU;
   }
   state.t=t0+dt;
   if(timer.status==='running') timer.elapsed=state.t-timer.start;
   history.push({t:state.t,deg:state.motion.tiltRad*180/Math.PI});
   while(history.length>1&&history[0].t<state.t-.8) history.shift();
   sample();
  }
  state.t=end;
 }
 function read() {
  alive();
  const tilt=quantize(state.motion.tiltRad*180/Math.PI,.01);
  const span=quantize(Math.max(...history.map(x=>x.deg))-Math.min(...history.map(x=>x.deg)),.01);
  const ready=state.power&&Math.abs(rpm-state.direction*state.spinSetRPM)<=2;
  return {power:state.power,clamped:state.locked,
   direction:Math.abs(rpm)>.5?Math.sign(rpm):state.direction,
   setDirection:state.direction,
   rpm:quantize(Math.abs(rpm)+specimen.tachZero,G.spin.resolution),setRPM:quantize(state.spinSetRPM,1),ready,
   leverMm:quantize(state.leverMm,G.lever.resolution),massG:l.massG,
   tiltDeg:tilt,nutationDeg:span,
   smallNutation:!state.locked&&state.t-freeSince>=.8&&Math.abs(tilt)<=G.smallNutationDeg&&span<=G.smallNutationDeg,
   timer:{status:timer.status,seconds:quantize(timer.elapsed,G.timer.resolution),
    turns:state.gateTurns,completed:timer.edges},notice:state.notice};
 }
 function physicsReport() {alive();return contacts.report();}
 // Author-only collision diagnostic: never a measurement or a golden input.
 Object.defineProperty(read,'physicsReport',{value:physicsReport});
 Object.defineProperty(read,'trimGeometry',{value:()=>({xMm:specimen.trimX*1000,
  lengthMm:specimen.trimLength*1000,
  outerRadiusMm:Math.sqrt(specimen.trimMass/(specimen.trimDensity*Math.PI*specimen.trimLength)+(G.mechanics.shaftBore/1000)**2)*1000})});
 function answer(action) {
  active();keys(action,['action','inertia'],'answer');
  if(action.action!=='answer') throw Error('Invalid answer action');
  const inertia=number(action.inertia,-Number.MAX_VALUE,Number.MAX_VALUE,'inertia');
  const correct=Math.abs(inertia-specimen.inertia)<=Math.max(G.tolerance.absolute,G.tolerance.relative*specimen.inertia);
  state.result={correct,submitted:{inertia},checks:{inertia:correct}};
  state.phase=correct?'success':'failed';return structuredClone(state.result);
 }
 sample();
 return {state,turn,press,pick,move,rotate,release,advance,read,answer,physicsReport,
  destroy(){destroyed=true;}};
}
