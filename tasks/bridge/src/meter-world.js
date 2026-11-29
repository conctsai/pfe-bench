import {common,keys,number} from '../shared/validate.js';
import {MB} from './meter-geometry.js';
import {clamp,advanceMeter,displayReading,contactState} from './meter-physics.js';

export function createMeterWorld(config) {
 const seed=common(config,'bridge');
 const instrument=keys(config.instrument??{},['design'],'instrument');
 if(instrument.design!=='meter-bridge')throw Error('Invalid meter bridge design');
 const initial=keys(config.initial??{},['resistance','positionMm','zeroError','power','protected','voltage'],'initial');
 let randomState=seed>>>0;
 function random(){randomState=(randomState+0x6d2b79f5)>>>0;let t=randomState;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;}
 // Specimen and calibration errors are closure-private. Neither read() nor the
 // reference receives them. A fixed, labelled standard is the only known R.
 const device=Object.freeze({
  unknownOhm:number(initial.resistance??(75+120*random()),20,2000,'resistance'),
  zeroError:number(initial.zeroError??((random()-.5)*.12),-.2,.2,'zeroError'),
  emfV:number(initial.voltage??MB.emfV,.5,2,'voltage'),
 });
 for(const k of ['power','protected'])if(initial[k]!==undefined&&typeof initial[k]!=='boolean')throw Error('Invalid '+k);
 const position=number(initial.positionMm??320,MB.travelMinMm,MB.travelMaxMm,'positionMm');
 const s={task:'bridge',seed,instrument:{design:'meter-bridge',detector:'analog'},phase:'active',action_index:0,
  clicks:[],result:null,held:null,time:0,evidence:[],
  positionMm:position,coarseMm:position,fineMm:0,commandMm:position,velocityMmS:0,
  driveMode:'traverse',winding:{traverse:0,fine:0},knobTurns:{traverse:0,fine:0},
  jockeyDown:false,plungerMm:MB.probeUpMm,plungerVelocityMmS:0,
  power:initial.power??false,protected:initial.protected??true,zeroAdjust:0,
  angleRad:device.zeroError*MB.fullScaleAngle,angularVelocity:0,
  sourceVoltageV:0,wireTemperatureK:MB.ambientK,maxKclResidualA:0,maxPowerResidualW:0};
 let destroyed=false;
 const active=()=>{if(destroyed)throw Error('World destroyed');if(s.phase!=='active')throw Error('Session ended');};
 function turn(id,turns){
  active();number(turns,-20,20,'turns');
  if(id==='zero'){s.zeroAdjust=clamp(s.zeroAdjust+turns*MB.zeroPerTurn,-.4,.4);return true;}
  if(!['traverse','fine'].includes(id))return false;
  // Cam interlock: a lowered or still retracting probe locks the rack. Trying
  // to traverse cannot drag the tip through the resistance wire.
  if(s.jockeyDown||s.plungerMm<MB.probeUpMm-.03)return false;
  s.driveMode=id;
  // Coarse position plus a finite ±10 mm fine trim are operator setpoints.
  // Their shafts show accepted input turns; the rack moves only in advance().
  const field=id==='fine'?'fineMm':'coarseMm',pitch=id==='fine'?MB.finePitchMm:MB.traversePitchMm;
  const lo=id==='fine'?MB.fineMinMm:MB.travelMinMm,hi=id==='fine'?MB.fineMaxMm:MB.travelMaxMm;
  const before=s[field];s[field]=clamp(before+turns*pitch,lo,hi);
  s.knobTurns[id]+=(s[field]-before)/pitch;
  s.commandMm=clamp(s.coarseMm+s.fineMm,MB.travelMinMm,MB.travelMaxMm);
  return true;
 }
 function press(id){
  active();
  if(id==='power')s.power=!s.power;
  else if(id==='protect')s.protected=!s.protected;
  else if(id==='jockey'){
   if(!s.jockeyDown&&displayReading(s).traveling)return false;
   s.jockeyDown=!s.jockeyDown;
  }else return false;
  return true;
 }
 function advance(seconds){
  active();number(seconds,0,2,'seconds');advanceMeter(s,device,seconds);
  s.evidence.push({time:s.time,...displayReading(s),contactForceN:contactState(s).forceN});
  if(s.evidence.length>5000)s.evidence.splice(0,1000);
 }
 function answer(a){
  active();keys(a,['action','R'],'answer');
  const error=Math.abs(a.R-device.unknownOhm)/device.unknownOhm;
  const correct=Number.isFinite(a.R)&&a.R>=0&&error<=.003;
  s.result={score:correct?1:0,target:device.unknownOhm,submitted:structuredClone(a),relativeError:error};
  s.phase=correct?'success':'failure';return s.result;
 }
 return {state:s,turn,press,advance,answer,read:()=>displayReading(s),measurement:()=>displayReading(s),
  audit:()=>({max_kcl_residual_A:s.maxKclResidualA,max_power_residual_W:s.maxPowerResidualW,
   contact:contactState(s),wire_temperature_K:s.wireTemperatureK}),
  destroy(){destroyed=true;}};
}
