import {common,keys,number} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp,quantize,operatingPoint,maximumPower,settle,meterReading} from './physics.js';

export function createWorld(config) {
 const seed=common(config,'silicon-photovoltaic');
 const instrument=keys(config.instrument===undefined?{}:config.instrument,['variant'],'instrument');
 const variant=instrument.variant===undefined?(seed%2?'bench':'module'):instrument.variant;
 if(!['bench','module'].includes(variant)) throw Error('Invalid variant');
 const initial=keys(config.initial===undefined?{}:config.initial,['loadOhm','luxSetting','lampOn'],'initial');
 const loadOhm=quantize(initial.loadOhm===undefined?120:
  number(initial.loadOhm,G.loadMin,G.loadMax,'initial.loadOhm'),G.loadQuantum);
 const luxSetting=quantize(initial.luxSetting===undefined?4000:
  number(initial.luxSetting,G.luxMin,G.luxMax,'initial.luxSetting'),1);
 const lampOn=initial.lampOn===undefined?false:initial.lampOn;
 if(typeof lampOn!=='boolean') throw Error('Invalid initial.lampOn');

 let rng=seed>>>0;
 function random() {
  rng=(rng+0x6d2b79f5)>>>0;
  let t=rng;
  t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61);
  return ((t^(t>>>14))>>>0)/4294967296;
 }
 const requiredLux=6000+1000*Math.floor(6*random());
 // Specimen and maximum are closure-private. Required illuminance is a public
 // engraved work-order value, not an inferred specimen parameter.
 const cell=Object.freeze({
  responsivity:.29+.14*random(),ideality:1.12+.34*random(),
  saturationA:2e-9*Math.pow(10,random()),
  seriesOhm:.30+1.4*random(),shuntOhm:1200+3000*random()
 });
 const target=maximumPower(requiredLux,cell);
 const illuminanceLux=lampOn?.73*luxSetting:0;
 const dc=operatingPoint(illuminanceLux,loadOhm,cell);
 const state={
  phase:'active',action_index:0,clicks:[],result:null,
  variant,requiredLux,t:0,loadOhm,luxSetting,lampOn,illuminanceLux,
  meterVoltageV:dc.voltageV,meterCurrentMA:dc.currentMA,
  meterLux:illuminanceLux,sinceChange:4
 };
 let destroyed=false;
 function alive() { if(destroyed) throw Error('World destroyed'); }
 function active() { alive(); if(state.phase!=='active') throw Error('Session ended'); }
 function turn(id,turns) {
  active(); number(turns,-20,20,'turns');
  if(!['load','lamp'].includes(id)) return false;
  const load=id==='load',key=load?'loadOhm':'luxSetting';
  const next=quantize(clamp(state[key]+turns*(load?G.loadPitch:G.luxPitch),
   load?G.loadMin:G.luxMin,load?G.loadMax:G.luxMax),load?G.loadQuantum:1);
  if(next!==state[key]) { state[key]=next; state.sinceChange=0; }
  return true;
 }
 function press(id) {
  active();
  if(id!=='power') return false;
  state.lampOn=!state.lampOn; state.sinceChange=0;
  return true;
 }
 function advance(seconds) {
  active(); number(seconds,0,120,'seconds');
  settle(state,seconds,cell);
  state.t+=seconds; state.sinceChange+=seconds;
 }
 function read() { alive(); return meterReading(state); }
 function answer(action) {
  active(); keys(action,['action','power','load'],'answer');
  if(action.action!=='answer') throw Error('Invalid answer action');
  const power=number(action.power,-Number.MAX_VALUE,Number.MAX_VALUE,'power');
  const load=number(action.load,-Number.MAX_VALUE,Number.MAX_VALUE,'load');
  const checks={
   power:Math.abs(power-target.powerMW)<=Math.max(G.tolerance.powerFloorMW,
    G.tolerance.powerRelative*target.powerMW),
   load:Math.abs(load-target.loadOhm)<=Math.max(G.tolerance.loadFloorOhm,
    G.tolerance.loadRelative*target.loadOhm),
   illumination:state.lampOn && state.sinceChange>=G.stableAfterS &&
    Math.abs(state.meterLux-requiredLux)<=G.tolerance.lux
  };
  const correct=Object.values(checks).every(Boolean);
  state.result={correct,submitted:{power,load},checks};
  state.phase=correct?'success':'failed';
  return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
