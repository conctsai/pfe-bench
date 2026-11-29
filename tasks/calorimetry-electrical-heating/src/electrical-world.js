import {common,keys,number} from '../shared/validate.js';
import {G,mechanicalAudit} from './electrical-geometry.js';
import {clamp,nearest,circuit,advanceElectrical,storedEnergy} from './electrical-physics.js';

export function createElectricalWorld(config) {
 const seed=common(config,'calorimetry');
 const instrument=keys(config.instrument??{},['design'],'instrument');
 if(instrument.design!=='electrical-heating')throw Error('Invalid electrical design');
 const initial=keys(config.initial??{},['specificHeat','metalMass','ambient','temperature','voltage',
  'heaterDepth','probeDepth','jacketClosure','outputOn','resistance20','emissivity','thermalConductivity'],'initial');
 let r=seed>>>0;
 const random=()=>{r=(r+0x6d2b79f5)>>>0;let x=r;x=Math.imul(x^(x>>>15),x|1);
  x^=x+Math.imul(x^(x>>>7),x|61);return ((x^(x>>>14))>>>0)/4294967296;};
 // Target and material constants are closure-private. The reference receives
 // neither this object nor an energy-to-capacity shortcut.
 const defaults={specificHeat:370+480*random(),mass:.46+Math.floor(1500*random())/10000,
  resistance20:11.5+random(),emissivity:.25+.12*random(),ambient:nearest(21+4*random(),.01)};
 const p=Object.freeze({
  specificHeat:number(initial.specificHeat??defaults.specificHeat,200,1000,'specificHeat'),
  mass:number(initial.metalMass??defaults.mass,.4,.8,'metalMass'),
  resistance20:number(initial.resistance20??defaults.resistance20,9,15,'resistance20'),
  emissivity:number(initial.emissivity??defaults.emissivity,.1,.8,'emissivity'),
  thermalConductivity:initial.thermalConductivity===undefined?null:number(initial.thermalConductivity,.1,5000,'thermalConductivity'),
 });
 const ambient=number(initial.ambient??defaults.ambient,15,30,'ambient');
 const T=number(initial.temperature??ambient,15,65,'temperature');
 const outputOn=initial.outputOn??false;if(typeof outputOn!=='boolean')throw Error('Invalid outputOn');
 const drive=Object.fromEntries([['heater','heaterDepth',G.stroke],['probe','probeDepth',G.stroke],
  ['jacket','jacketClosure',G.jacketTravel]].map(([id,key,max])=>{
   const value=number(initial[key]??0,0,max,key);return [id,{position:value,target:value}];
  }));
 // Nuisance stream is separate from the original specimen draws.
 const probeZero=p.thermalConductivity===null?0:3.8+((Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
 const s={task:'calorimetry',seed,instrument:{design:'electrical-heating'},
  phase:'active',action_index:0,clicks:[],result:null,held:null,time:0,
  ambient,blockTemperature:T,heaterTemperature:T,probeTemperature:T,indicatedTemperature:T,
  balanceIndication:p.mass,voltageSet:number(initial.voltage??4,0,18,'voltage'),outputOn,cutout:false,
  drive,clockElapsed:0,heatingElapsed:0,clockRunning:false,
  inputEnergy:0,lostEnergy:0,leadEnergy:0,maxPenetration:0,evidence:[]};
 if(p.thermalConductivity!==null){s.blockCells=Array(8).fill(T);s.probeCells=Array(7).fill(T);}
 const initialEnergy=storedEnergy(s,p);let destroyed=false;
 const alive=()=>{if(destroyed)throw Error('World destroyed');};
 const active=()=>{alive();if(s.phase!=='active')throw Error('Session ended');};
 function read() {
  alive();const e=circuit(s,p);
  return {T:nearest(s.indicatedTemperature+probeZero,.01),ambient:nearest(s.ambient,.01),
   V:nearest(e.V,.01),I:nearest(e.I,.001),
   t:Math.round(s.clockElapsed*100)/100,heatingTime:Math.round(s.heatingElapsed*100)/100,
   mass:nearest(s.balanceIndication,.0001),heaterCapacity:G.heaterCapacity,probeCapacity:G.probeCapacity,
   calibration:{sensor:s.probeCells?'tip':'sheath',diameter:2*G.blockR,height:G.blockH,boreDepth:G.boreDepth,heaterBore:2*G.heaterBoreR,probeBore:2*G.probeBoreR,freeGap:G.airGap,bulbLength:s.probeCells?G.probeBulbLength:0},
   voltageSet:nearest(s.voltageSet,.01),output:s.outputOn&&!s.cutout,cutout:s.cutout,
   drive:Object.fromEntries(Object.entries(s.drive).map(([id,d])=>[id,{position:nearest(d.position,.1),target:nearest(d.target,.1)}]))};
 }
 function audit() {
  alive();const a=mechanicalAudit(s);s.maxPenetration=Math.max(s.maxPenetration,a.max_penetration);
  return {...a,model:s.blockCells?'Guided blind bores; axisymmetric 2-ring/4-slice solid, heater, 4-mm Pt bulb + 6 stem cells; conservative RK4':'Guided blind-bores and split insulation; three energy reservoirs + Pt indication; RK4',
   max_recorded_penetration:s.maxPenetration,
   energy_balance_error:storedEnergy(s,p)-initialEnergy-s.inputEnergy+s.lostEnergy,
   terminal_input_J:s.inputEnergy,environment_loss_J:s.lostEnergy,lead_loss_outside_block_J:s.leadEnergy};
 }
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  if(id==='voltage')s.voltageSet=clamp(s.voltageSet+turns*G.voltagePitch,0,18);
  else if(s.drive[id]){
   const max=id==='jacket'?G.jacketTravel:G.stroke,pitch=id==='jacket'?G.jacketPitch:G.feedPitch;
   s.drive[id].target=clamp(s.drive[id].target+turns*pitch,0,max);
  }else return false;
  return true;
 }
 function press(id) {
  active();
  if(id==='output'){
   if(s.cutout){if(s.heaterTemperature>=70)return true;s.cutout=false;}
   s.outputOn=!s.outputOn;
  }else if(id==='clock')s.clockRunning=!s.clockRunning;
  else if(id==='resetClock'){s.clockElapsed=0;s.heatingElapsed=0;s.clockRunning=false;}
  else return false;
  return true;
 }
 function advance(seconds) {
  active();number(seconds,0,3600,'seconds');advanceElectrical(s,p,seconds);audit();
  s.evidence.push({step:s.action_index,...read()});
  if(s.evidence.length>2500)s.evidence.splice(0,500);
 }
 function answer(a) {
  active();keys(a,['action','c'],'answer');number(a.c,Number.MIN_VALUE,100000,'c');
  const error=Math.abs(a.c-p.specificHeat),tolerance=.05*p.specificHeat,ok=error<=tolerance;
  s.result={submitted:structuredClone(a),error,tolerance,score:ok?1:0};s.phase=ok?'success':'failure';
  return structuredClone(s.result);
 }
 audit();
 return {state:s,read,turn,press,advance,answer,audit,destroy(){destroyed=true;}};
}
