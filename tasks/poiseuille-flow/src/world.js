import {common,keys,number} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp,flowInterval,displayReading,periodicPressure,sourcePressure} from './physics.js';

export function createWorld(config) {
 const seed=common(config,'poiseuille-flow');
 const instrument=config.instrument??{};
 keys(instrument,['variant'],'instrument');
 const variant=instrument.variant??(seed%2?'bench':'module');
 if(!['bench','module'].includes(variant))throw Error('Invalid variant');
 const initial=config.initial??{};
 const calibrationKeys=['pressureZeroPa','sourceGain','rippleFraction','ripplePeriodS','ripplePhaseDeg'];
 keys(initial,['setpointPa','volumeML','elapsedS','collecting',...calibrationKeys],'initial');
 const calibrated=calibrationKeys.some(k=>initial[k]!==undefined);
 // Persistent hardware conditions, deliberately not put in state or read().
 const zero=initial.pressureZeroPa===undefined?0:number(initial.pressureZeroPa,-500,500,'initial.pressureZeroPa');
 const drive=calibrated?{
  sourceGain:initial.sourceGain===undefined?1:number(initial.sourceGain,.5,1.5,'initial.sourceGain'),
  rippleFraction:initial.rippleFraction===undefined?0:number(initial.rippleFraction,0,.8,'initial.rippleFraction'),
  ripplePeriodS:initial.ripplePeriodS===undefined?13:number(initial.ripplePeriodS,2,120,'initial.ripplePeriodS'),
  ripplePhaseDeg:initial.ripplePhaseDeg===undefined?0:number(initial.ripplePhaseDeg,-360,360,'initial.ripplePhaseDeg')
 }:null;
 const setpointPa=initial.setpointPa===undefined?0:number(initial.setpointPa,0,G.pressureMaxPa,'initial.setpointPa');
 const volumeML=initial.volumeML===undefined?0:number(initial.volumeML,0,G.capacityML,'initial.volumeML');
 const elapsedS=initial.elapsedS===undefined?0:number(initial.elapsedS,0,G.timerMaxS,'initial.elapsedS');
 const collecting=initial.collecting===undefined?false:initial.collecting;
 if(typeof collecting!=='boolean')throw Error('Invalid initial.collecting');
 if(collecting&&(volumeML>=G.capacityML||elapsedS>=G.timerMaxS))throw Error('Initial collection is at a stop');

 // The unknown is generated once and never copied to state or read().
 let x=(seed+0x6d2b79f5)>>>0;
 x=Math.imul(x^(x>>>15),x|1);
 x^=x+Math.imul(x^(x>>>7),x|61);
 const random=((x^(x>>>14))>>>0)/4294967296;
 const viscosity=(1.05+1.35*random)*1e-3;
 const tube=G.tubes[variant];
 const state={
  phase:'active',action_index:0,clicks:[],result:null,variant,
  t:0,setpointPa,pressurePa:drive?periodicPressure(setpointPa,drive,0):setpointPa,volumeML,elapsedS,
  collecting,draining:false,full:volumeML===G.capacityML,
  timerOver:elapsedS===G.timerMaxS,
  winding:{pressure:setpointPa/G.pressurePerTurnPa}
 };
 function sensor() {
  if(!drive)return;
  state.pressureIndicationPa=state.pressurePa+zero;
  state.pressureStable=Math.abs(sourcePressure(state.setpointPa,drive,state.t)-state.pressurePa)<=2;
 }
 sensor();
 // Mechanical stroke is a renderer-only quantity, not a numeric observation.
 // The cam keeps rotating unloaded at SET=0; no phase reset on command changes.
 if(drive?.rippleFraction>0)Object.defineProperty(state,'pumpStrokeMM',{
  get:()=>4*(1+Math.sin(2*Math.PI*state.t/drive.ripplePeriodS+drive.ripplePhaseDeg*Math.PI/180))
 });
 let destroyed=false;
 const alive=()=>{if(destroyed)throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active')throw Error('Session ended');};

 function turn(id,turns) {
  active(); number(turns,-20,20,'turns');
  if(id!=='pressure')return false;
  state.setpointPa=clamp(state.setpointPa+turns*G.pressurePerTurnPa,0,G.pressureMaxPa);
  state.winding.pressure=state.setpointPa/G.pressurePerTurnPa;
  sensor();
  return true;
 }
 function press(id) {
  active();
  if(id==='collect') {
   if(state.collecting)state.collecting=false;
   else if(!state.draining&&!state.full&&!state.timerOver)state.collecting=true;
   else return false;
  } else if(id==='reset') {
   if(state.collecting||state.draining)return false;
   // Reset the clock, not the liquid level. Drain is a separate operation.
   state.elapsedS=0; state.timerOver=false;
  } else if(id==='drain') {
   if(state.collecting)return false;
   state.draining=state.volumeML>0&&!state.draining;
  } else return false;
  return true;
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');
  const p0=state.pressurePa;
  const interval=dt=>flowInterval(p0,state.setpointPa,dt,tube,viscosity,drive,state.t);
  const end=interval(seconds);
  if(state.collecting&&seconds>0) {
   let dt=Math.min(seconds,G.timerMaxS-state.elapsedS);
   let incoming=interval(dt).volumeML;
   const room=G.capacityML-state.volumeML;
   if(incoming>=room) {
    // The float interlock closes the gate at the actual filling time.
    let lo=0,hi=dt;
    for(let i=0;i<42;i++) {
     const mid=(lo+hi)/2;
     if(interval(mid).volumeML<room)lo=mid;else hi=mid;
    }
    dt=(lo+hi)/2; incoming=room;
    state.full=true; state.collecting=false;
   }
   state.volumeML=Math.min(G.capacityML,state.volumeML+incoming);
   state.elapsedS=Math.min(G.timerMaxS,state.elapsedS+dt);
   if(state.elapsedS>=G.timerMaxS-1e-9) {
    state.elapsedS=G.timerMaxS;state.timerOver=true;state.collecting=false;
   }
  } else if(state.draining) {
   // Return pump: 25 mL/s. Incoming capillary flow remains in bypass.
   state.volumeML=Math.max(0,state.volumeML-G.drainRateMLPerS*seconds);
   if(state.volumeML<G.capacityML)state.full=false;
   if(state.volumeML===0)state.draining=false;
  }
  state.pressurePa=end.pressurePa;
  state.t+=seconds;
  sensor();
 }
 function read() {alive();return displayReading(state);}
 function answer(action) {
  active(); keys(action,['action','viscosity'],'answer');
  if(action.action!=='answer')throw Error('Invalid answer action');
  const submitted=number(action.viscosity,-Number.MAX_VALUE,Number.MAX_VALUE,'viscosity');
  const correct=Math.abs(submitted-viscosity)<=G.viscosityRelativeTolerance*viscosity;
  state.result={correct,submitted:{viscosity:submitted},checks:{viscosity:correct}};
  state.phase=correct?'success':'failed';
  return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
