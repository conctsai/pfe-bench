import {common,keys,number} from '../shared/validate.js';
import {D} from './substitution-geometry.js';
import {clamp,quantize,phasorReading} from './physics.js';
import {rayWeights,substitutionPhasor,integrateSubstitution} from './substitution-physics.js';

export function createSubstitutionWorld(config) {
 const seed=common(config,'modulated-light-speed');
 keys(config.instrument,['design'],'instrument');
 if(config.instrument.design!==D.design)throw Error('Invalid instrument.design');
 const initial=config.initial===undefined?{}:config.initial;
 keys(initial,['slideMm','frequencyMHz','power'],'initial');
 const slideMm=initial.slideMm===undefined?0:number(initial.slideMm,D.slide.minMm,D.slide.maxMm,'initial.slideMm');
 const frequencyMHz=initial.frequencyMHz===undefined?40:quantize(number(initial.frequencyMHz,D.frequency.minMHz,D.frequency.maxMHz,'initial.frequencyMHz'),D.frequency.resolutionMHz);
 const power=initial.power===undefined?false:initial.power;
 if(typeof power!=='boolean')throw Error('Invalid initial.power');
 let rng=seed>>>0;
 function random() {
  rng=(rng+0x6d2b79f5)>>>0;
  let t=rng;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);
  return ((t^(t>>>14))>>>0)/4294967296;
 }
 // Identical seed convention to the legacy medium, but a different optical
// arrangement. No unknown speed, index, electronic delay or phasor in state.
 const medium=Object.freeze({speedMps:(1.78+.55*random())*1e8,
  fixedDelayNs:2+4*random(),offsetDeg:360*random(),attenuationPm:.24+.46*random(),
  pickupVoltage:.55+.3*random(),pickupDelayNs:2+5*random(),
  pickupRcNs:.1+.4*random(),pickupOffsetDeg:360*random()});
 const state={phase:'active',action_index:0,clicks:[],result:null,
  design:D.design,variant:D.design,slideMm,slideSetMm:slideMm,slideVelocityMmS:0,
  frequencyMHz,power,relative:false,held:null,timeS:0,
  winding:{sample:slideMm/D.slide.pitchMm,frequency:(frequencyMHz-D.frequency.minMHz)/D.frequency.pitchMHz}};
 let sensorNoise={i:0,q:0};
 let phasor=substitutionPhasor(slideMm,frequencyMHz,power,medium),zeroDeg=null,destroyed=false;
 const target=()=>substitutionPhasor(state.slideMm,state.frequencyMHz,state.power,medium);
 const alive=()=>{if(destroyed)throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active')throw Error('Session ended');};
 function read() {
  alive();const weights=rayWeights(state.slideMm);
  const path=weights[0]>1-1e-9?'AIR':weights[2]>1-1e-9?'SLAB x2':weights[1]>1-1e-9?'SLAB x1':'EDGE / MIX';
  const raw=phasorReading(phasor,target(),state.power,zeroDeg);
  const measured={i:phasor.i+sensorNoise.i,q:phasor.q+sensorNoise.q};
  const absolute=quantize((Math.atan2(measured.q,measured.i)*180/Math.PI+360)%360,.01);
  const phase=zeroDeg===null?absolute:quantize(((absolute-zeroDeg+540)%360)-180,.01);
  return {...raw,phaseDeg:raw.phaseDeg===null?null:Number(phase.toFixed(2)),
   signalMv:state.power?Number((Math.hypot(measured.i,measured.q)*1000).toFixed(1)):0,
   slideMm:Number(quantize(state.slideMm,.1).toFixed(1)),slideSetMm:Number(state.slideSetMm.toFixed(1)),
   moving:Math.abs(state.slideMm-state.slideSetMm)>.02||Math.abs(state.slideVelocityMmS)>.05,
   path,frequencyMHz:Number(state.frequencyMHz.toFixed(2)),
   calibration:{faceAMm:D.sample.faceAMm,faceBMm:D.sample.faceBMm,airSpeedMps:D.airSpeedMps}};
 }
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  if(id==='sample') {
   state.slideSetMm=quantize(clamp(state.slideSetMm+turns*D.slide.pitchMm,D.slide.minMm,D.slide.maxMm),.1);
   state.winding.sample=state.slideSetMm/D.slide.pitchMm;
  } else if(id==='frequency') {
   state.frequencyMHz=quantize(clamp(state.frequencyMHz+turns*D.frequency.pitchMHz,D.frequency.minMHz,D.frequency.maxMHz),D.frequency.resolutionMHz);
   state.winding.frequency=(state.frequencyMHz-D.frequency.minMHz)/D.frequency.pitchMHz;
  } else return false;
  return true;
 }
 function press(id) {
  active();
  if(id==='power'){state.power=!state.power;zeroDeg=null;state.relative=false;}
  else if(id==='zero') {
   const r=read();
   if(state.relative){zeroDeg=null;state.relative=false;}
   else if(r.locked&&!r.moving){zeroDeg=r.phaseDeg;state.relative=true;}
   else return false;
  } else return false;
  return true;
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');
  const next=integrateSubstitution({position:state.slideMm,velocity:state.slideVelocityMmS,phasor},state.slideSetMm,state.frequencyMHz,state.power,medium,seconds);
  state.slideMm=next.position;state.slideVelocityMmS=next.velocity;phasor=next.phasor;state.timeS+=seconds;
  // Two quadrature amplifier voltage-noise samples per positive time step.
  // Reading/rendering alone never resamples noise or advances the experiment.
  if(seconds>0) {
   const radius=Math.sqrt(-2*Math.log(Math.max(1e-12,random())))*.0002;
   const angle=2*Math.PI*random();sensorNoise={i:radius*Math.cos(angle),q:radius*Math.sin(angle)};
  }
 }
 // Motor screw and keyed guides are captive; pick/move/rotate do not detach
// the slab, move the bolted reflector or introduce an unmodelled degree of freedom.
 const constrained=()=>{active();return false;};
 function answer(action) {
  active();keys(action,['action','speed'],'answer');
  if(action.action!=='answer')throw Error('Invalid answer action');
  const speed=number(action.speed,-Number.MAX_VALUE,Number.MAX_VALUE,'speed');
  const ok=Math.abs(speed-medium.speedMps)<=D.toleranceRelative*medium.speedMps;
  state.result={correct:ok,submitted:{speed},checks:{speed:ok}};state.phase=ok?'success':'failed';
  return structuredClone(state.result);
 }
 return {state,read,turn,press,advance,answer,pick:constrained,move:constrained,rotate:constrained,
  release(){active();state.held=null;},destroy(){destroyed=true;}};
}
