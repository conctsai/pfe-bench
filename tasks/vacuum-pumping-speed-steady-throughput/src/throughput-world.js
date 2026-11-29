import {common,keys,number} from '../shared/validate.js';
import {G} from './geometry.js';
import {T,volumeL,referencePressurePa,witnessHzPerPaL} from './throughput-geometry.js';
import {clamp,chamberSpeed,quantized} from './physics.js';
import {freshFilm,launchFilm,evolveThroughput,capillaryFullFlow,nonidealSpeed,gaugeBridgeReading,gaugeReadNoise,adsorbedEquilibrium,primaryPressurePa,waterVapourPa} from './throughput-physics.js';

export function createThroughputWorld(config) {
 const seed=common(config,'vacuum-pumping-speed');
 const instrument=keys(config.instrument,['design','nonideal','coupled'],'instrument');
 if(instrument.design!==T.design)throw Error('Invalid throughput design');
 const initial=keys(config.initial===undefined?{}:config.initial,['pressurePa','gaugePa','pump','valve','inlet','clockS','meterTemperatureK','outgasAmplitudeQ','outgasTauS','pumpRolloffPa','lineTransitionPa'],'initial');
 const init=(name,fallback,lo,hi)=>initial[name]===undefined?fallback:number(initial[name],lo,hi,'initial.'+name);
 const pressure=init('pressurePa',24,0,90),gauge=init('gaugePa',pressure,0,100);
 const pump=initial.pump===undefined?false:initial.pump;
 if(typeof pump!=='boolean')throw Error('Invalid initial.pump');
 let rng=seed>>>0;
 function random() {
  rng=(rng+0x6d2b79f5)>>>0;
  let x=rng;x=Math.imul(x^(x>>>15),x|1);x^=x+Math.imul(x^(x>>>7),x|61);
  return ((x^(x>>>14))>>>0)/4294967296;
 }
 const pumpLps=.80+.55*random(),lineLps=.95+.70*random(),backgroundQ=.06+.14*random();
 const capillaryRadiusMm=.0886+.007*random();
 const nonideal=instrument.nonideal===true;
 if(instrument.nonideal!==undefined&&typeof instrument.nonideal!=='boolean')throw Error('Invalid nonideal selector');
 const coupled=instrument.coupled===true;
 if((instrument.coupled!==undefined&&typeof instrument.coupled!=='boolean')||(coupled&&!nonideal))throw Error('Invalid coupled selector');
 const device=Object.freeze({nonideal,coupled,meterTemperatureK:init('meterTemperatureK',280,275,320),temperatureK:T.temperatureK,
  outgasAmplitudeQ:init('outgasAmplitudeQ',.85,0,3),outgasTauS:init('outgasTauS',220,20,1200),
  pumpRolloffPa:init('pumpRolloffPa',25,10,100),lineTransitionPa:init('lineTransitionPa',8,2,20),volumeL:volumeL(),gaugeTauS:T.gaugeTauS,pumpLps,lineLps,backgroundQ:nonideal?8*backgroundQ:backgroundQ,
  inletMaxQ:capillaryFullFlow(capillaryRadiusMm,T.capillaryLengthMm,T.gasViscosityPas,T.meterPressurePa),
  meterPressurePa:T.meterPressurePa,gaugeZeroPa:.35+.45*random(),gaugeGain:.91+.10*random(),
  gaugeCurve:.12+.12*random(),noiseKey:Math.floor(random()*4294967296),gaugePlayHalfPa:1.4+.9*random()});
 let gas={pressure,gauge,headTemperatureK:293.15,
  ...(coupled?{sidePressurePa:pressure,adsorbedPaL:adsorbedEquilibrium(pressure,T.temperatureK),temperatureK:T.temperatureK,
   sideTemperatureK:T.temperatureK,meterTemperatureK:device.meterTemperatureK,gaugePlayPa:gauge,
   referenceDry:(device.meterPressurePa-waterVapourPa(device.meterTemperatureK))/device.meterTemperatureK,
   referenceWater:waterVapourPa(device.meterTemperatureK)/device.meterTemperatureK}: {})},destroyed=false;
 const state={nonideal,coupled,phase:'active',action_index:0,clicks:[],result:null,design:T.design,
  pump,valve:init('valve',0,0,1),inlet:init('inlet',0,0,1),clockS:init('clockS',0,0,9000),elapsedS:0,
  gaugeSource:0,humidityRef:0,meterClockRunning:false,meterClockS:0,film:freshFilm(),winding:{valve:0,inlet:0},mechanicalMotion:{initialTurns:{},events:[]}};
 state.winding={valve:state.valve/G.valvePitch,inlet:state.inlet/G.inletPitch,...(coupled?{source:0}: {})};
 state.mechanicalMotion.initialTurns={...state.winding};
 function alive() {if(destroyed)throw Error('World destroyed');}
 function active() {alive();if(state.phase!=='active')throw Error('Session ended');}
 function read() {
  alive();
  const indicated=nonideal?gaugeBridgeReading(coupled?gas.gaugePlayPa:gas.gauge,gas.headTemperatureK,device)+gaugeReadNoise(state.elapsedS,device.noiseKey):gas.gauge;
  const overload=indicated>G.pressureMaxPa;
  const pressurePa=overload?null:quantized(indicated,G.pressureQuantumPa,G.pressureDigits);
  const timeS=quantized(state.clockS,G.timeQuantumS,G.timeDigits),f=state.film;
  const meterClockS=quantized(state.meterClockS,T.timerQuantumS,2);
  return {pressurePa,pressureText:overload?'OL >100':pressurePa.toFixed(3),overload,
   timeS,timeText:timeS.toFixed(2),pump:state.pump,
   valvePct:quantized(100*state.valve,.1,1),inletPct:quantized(100*state.inlet,.1,1),
   ...(coupled?{}:{volumeL:Number(device.volumeL.toFixed(3)),gaugeTauS:T.gaugeTauS,gateVolumeMl:T.gateVolumeMl}),
   markedPa:G.markedPa,
   meterPressurePa:quantized(primaryPressurePa(f.active,device),1,0),
   temperatureK:coupled?Number(gas.temperatureK.toFixed(2)):T.temperatureK,
   meterClockS,meterClockText:meterClockS.toFixed(2),meterClockRunning:state.meterClockRunning,
   launchReady:!f.active,
   ...(nonideal?{nonideal:true,meterTemperatureK:Number((coupled?gas.meterTemperatureK:device.meterTemperatureK).toFixed(2)),
    gaugeSource:state.gaugeSource,headTemperatureK:Number(gas.headTemperatureK.toFixed(2)),
    referencePa:Array.from({length:coupled?4:3},(_,i)=>Number(referencePressurePa(i).toFixed(3)))}: {}),
   ...(coupled?{coupled:true,sidePressurePa:quantized(gas.sidePressurePa,.005,3),
    sideTemperatureK:Number(gas.sideTemperatureK.toFixed(2)),
    referenceCellPa:quantized((gas.referenceDry+gas.referenceWater)*gas.meterTemperatureK,1,0),
    humidityRef:state.humidityRef,
    quartzReferenceHz:quantized(5e6+.12*(gas.headTemperatureK-293.15)+.05*Math.sin(state.elapsedS/29),.01,2),
    quartzWallHz:quantized(5e6+.12*(gas.headTemperatureK-293.15)+.05*Math.sin(state.elapsedS/29)-
     witnessHzPerPaL()*gas.adsorbedPaL+5*gaugeReadNoise(state.elapsedS,device.noiseKey^0x31415926),.01,2)}: {})};
 }
 function selectSource(index) {
  const from=state.winding.source;
  state.gaugeSource=(index%5+5)%5;state.winding.source=state.gaugeSource/5;
  state.mechanicalMotion.events.push({step:state.action_index,id:'source',kind:'turn',fromTurns:from,toTurns:state.winding.source});
 }
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  if(id==='source'&&coupled){selectSource(state.gaugeSource+Math.round(5*turns));return true;}
  if(!['valve','inlet'].includes(id))return false;
  const pitch=id==='valve'?G.valvePitch:G.inletPitch,from=state.winding[id];
  state[id]=clamp(state[id]+turns*pitch,0,1);state.winding[id]=state[id]/pitch;
  state.mechanicalMotion.events.push({step:state.action_index,id,kind:'turn',fromTurns:from,toTurns:state.winding[id]});
  return true;
 }
 function press(id) {
  active();
  if(id==='pump')state.pump=!state.pump;
  else if(id==='zero')state.clockS=0;
  else if(id==='source'&&coupled){selectSource(state.gaugeSource+1);return true;}
  else if(id==='source'&&nonideal)state.gaugeSource=(state.gaugeSource+1)%4;
  else if(id==='humidityRef'&&coupled)state.humidityRef=(state.humidityRef+1)%3;
  else if(id==='meterClock') {
   if(state.meterClockRunning)state.meterClockRunning=false;
   else {state.meterClockS=0;state.meterClockRunning=true;}
  } else if(id==='film')launchFilm(state.film);
  else return false;
  state.mechanicalMotion.events.push({step:state.action_index,id,kind:'press',pathMm:[0,G.mechanics.button.strokeMm,0]});
  return true;
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');
  gas=evolveThroughput(gas,state.film,seconds,state,device);
  state.clockS+=seconds;state.elapsedS+=seconds;if(state.meterClockRunning)state.meterClockS+=seconds;
 }
 function answer(action) {
  active();keys(action,['action','speed'],'answer');
  if(action.action!=='answer')throw Error('Invalid answer action');
  const speed=number(action.speed,-Number.MAX_VALUE,Number.MAX_VALUE,'speed');
  // Same target condition and tolerance as the legacy task. No procedure checks.
  const target=nonideal?nonidealSpeed(G.markedPa,1,device,true):chamberSpeed(G.markedPa,1,device,true);
  const ok=Math.abs(speed-target)<=Math.max(G.acceptanceAbsoluteLps,G.acceptanceRelative*target);
  state.result={correct:ok,submitted:{speed},checks:{speed:ok}};state.phase=ok?'success':'failed';
  return structuredClone(state.result);
 }
 return {state,read,turn,press,advance,answer,destroy(){destroyed=true;}};
}
