import {common,keys,number} from '../shared/validate.js';
import {G} from './geometry.js';
import {flightSeconds,returnRatio} from './otdr-physics.js';

export const M=Object.freeze({
 referenceC:20,thermalTauS:8,receiverThermalTauS:16,mechanicalTauS:.35,
 voltageQuantumMv:.1,temperatureQuantumC:.1,radiusQuantumMm:.1,
 inputs:['DUT','DARK','REF','TIME'],
 delayUs:[10,40],delayWidthNs:200,
 tempMinC:18,tempMaxC:38,tempPitchC:5,radiusMinMm:18,radiusMaxMm:48,radiusPitchMm:5
});
const q=(x,s)=>Number((Math.round(x/s)*s).toFixed(4));
export const receiverMv=(ratio,p,T)=>p.offsetMv+p.tempOffsetMvC*(T-20)
 +p.gainMvDb*(1+p.gainTempC*(T-20))*(10*Math.log10(ratio)+60)
 +p.curvatureMvDb2*(10*Math.log10(ratio)+60)**2;

export function createMetrologyWorld(config) {
 const seed=common(config,'fiber-attenuation');
 keys(config.instrument,['variant','internalEvents','bidirectionalProfile','metrology'],'instrument');
 for(const id of ['internalEvents','bidirectionalProfile','metrology'])
  if(config.instrument[id]!==undefined&&typeof config.instrument[id]!=='boolean')throw Error('Invalid instrument.'+id);
 if(config.instrument.variant!=='otdr'||!config.instrument.metrology)throw Error('Invalid metrology variant');
 const initial=config.initial??{};
 if(config.initial===null)throw Error('Invalid initial');
 keys(initial,['power','connected','running','pulseNs','cursorAkm','cursorBkm','reverse','input','referenceDb','temperatureC','radiusMm'],'initial');
 let r=seed>>>0;
 const random=()=>{r=(r+0x6d2b79f5)>>>0;let x=r;x=Math.imul(x^(x>>>15),x|1);x^=x+Math.imul(x^(x>>>7),x|61);return ((x^(x>>>14))>>>0)/4294967296;};
 // Preserve the original specimen draw order and target; additions follow it.
 const device={attenuationDbKm:1.9+2*random(),lengthKm:2.8+.2*Math.floor(4*random()),
  backscatterPerKm:.0013+.0004*random(),events:config.instrument.internalEvents?[
   {distanceKm:.86+.16*random(),lossDb:.8+.35*random(),reflectance:2e-5,backscatterFactor:.65},
   {distanceKm:1.88+.16*random(),lossDb:1.1+.35*random(),reflectance:4e-5,backscatterFactor:1.45}
  ]:[],modeRadiusUm:4.5,modeRadiusSlopePerKm:config.instrument.bidirectionalProfile?.12+.06*random():0};
 device.modeCurvaturePerKm2=.055+.02*random();
 device.temperatureCoefficient=.035+.025*random();
 device.bendCoefficient=2.2+1.2*random();
 const electronics={offsetMv:1040+80*random(),gainMvDb:16+3*random(),
  curvatureMvDb2:.07+.045*random(),tempOffsetMvC:.45+.3*random(),gainTempC:.0008+.0004*random(),
  clockScale:1.018+.02*random(),clockOffsetUs:.13+.10*random(),darkRatio:1.5e-9+1.5e-9*random()};
 device.bendScaleMm=10.5+3*random();
 const bool=(id,v)=>{const x=initial[id]===undefined?v:initial[id];if(typeof x!=='boolean')throw Error('Invalid initial.'+id);return x;};
 const setting=(id,v,lo,hi,step)=>q(initial[id]===undefined?v:number(initial[id],lo,hi,id),step);
 const state={phase:'active',action_index:0,clicks:[],result:null,variant:'otdr',metrology:true,profile:true,
  t:0,power:bool('power',false),connected:bool('connected',false),running:false,reverse:bool('reverse',false),
  pulseNs:setting('pulseNs',100,50,500,10),cursorAkm:setting('cursorAkm',.1,0,5,.005),
  cursorBkm:setting('cursorBkm',.35,0,5,.005),input:setting('input',0,0,3,1),
  referenceDb:setting('referenceDb',-60,-90,-30,.01),
  temperatureSetC:setting('temperatureC',28,18,38,.1),radiusSetMm:setting('radiusMm',22,18,48,.1)};
 if(initial.running!==undefined&&initial.running!==false)throw Error('Single-shot acquisition requires a trigger');
 let temperatureC=24,receiverTemperatureC=24,radiusMm=24,destroyed=false,shot=0,capture=null,trace=Array(1001).fill(null);
 const active=()=>{if(destroyed||state.phase!=='active')throw Error('Session ended');};
 const noise=(i,n)=>{
  const h=(a)=>{let x=(seed^Math.imul(a+1,0x45d9f3b)^Math.imul(n+1,0x27d4eb2d))>>>0;x=Math.imul(x^(x>>>16),0x45d9f3b);x^=x>>>16;return (x>>>0)/4294967296-.5;};
  return .075*h(i)+.055*h(Math.floor(i/9))+.04*h(1007);
 };
 const clear=()=>{state.running=false;capture=null;trace=Array(1001).fill(null);};
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  const spec={cursorA:['cursorAkm',0,5,.005,.5],cursorB:['cursorBkm',0,5,.005,.5],
   pulse:['pulseNs',50,500,10,100],input:['input',0,3,1,4],
   reference:['referenceDb',-90,-30,.01,10],
   temperature:['temperatureSetC',18,38,.1,5],radius:['radiusSetMm',18,48,.1,5]}[id];
  if(!spec)return false;
  const [key,lo,hi,step,pitch]=spec,next=q(Math.max(lo,Math.min(hi,state[key]+turns*pitch)),step);
  if(next!==state[key]){state[key]=next;if(!id.startsWith('cursor'))clear();}
  return true;
 }
 function trigger() {
  const sourceRatio=10**((.4*Math.sin(state.t/17)+.015*(temperatureC-20))/10);
  const alpha=device.attenuationDbKm+device.temperatureCoefficient*(temperatureC-20)
   +device.bendCoefficient*Math.exp(-radiusMm/device.bendScaleMm);
  const specimen={...device,attenuationDbKm:alpha,reverse:state.reverse};
  const n=++shot;
  const wave=Array.from({length:1001},(_,i)=>{
   const nominalUs=flightSeconds(i*.005)*1e6;
   const seconds=(nominalUs-electronics.clockOffsetUs)/electronics.clockScale*1e-6;
   let ratio;
   if(state.input===0)ratio=electronics.darkRatio+sourceRatio*returnRatio(seconds,state.pulseNs,specimen,state.connected);
   else if(state.input===1)ratio=electronics.darkRatio;
   else if(state.input===2)ratio=10**(state.referenceDb/10);
   else ratio=M.delayUs.some(t=>seconds>=t*1e-6&&seconds<(t+M.delayWidthNs/1000)*1e-6)?1e-4:1e-8;
   const shotNoiseDb=state.input===0?.010*noise(i,n)*Math.sqrt(1+electronics.darkRatio/Math.max(ratio-electronics.darkRatio,1e-11)):0;
   ratio*=10**(Math.max(-.08,Math.min(.08,shotNoiseDb))/10);
   return q(Math.max(320,Math.min(1920,receiverMv(ratio,electronics,receiverTemperatureC)+noise(i,n))),M.voltageQuantumMv);
  });
  capture={wave,at:state.t,temperatureC:q(temperatureC,.1),receiverTemperatureC:q(receiverTemperatureC,.1),radiusMm:q(radiusMm,.1),
   sourceDb:q(10*Math.log10(sourceRatio),.01)};
  trace=Array(1001).fill(null);state.running=true;
 }
 function press(id) {
  active();
  if(id==='power'){state.power=!state.power;clear();}
  else if(id==='connect'){state.connected=!state.connected;clear();}
  else if(id==='end'){state.reverse=!state.reverse;clear();}
  else if(id==='run'){if(!state.power||state.running)return false;trigger();}
  else return false;
  return true;
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');
  temperatureC=state.temperatureSetC+(temperatureC-state.temperatureSetC)*Math.exp(-seconds/M.thermalTauS);
  const receiverTargetC=23+.12*(state.temperatureSetC-23)+(state.power?2.3:0);
  receiverTemperatureC=receiverTargetC+(receiverTemperatureC-receiverTargetC)*Math.exp(-seconds/M.receiverThermalTauS);
  radiusMm=state.radiusSetMm+(radiusMm-state.radiusSetMm)*Math.exp(-seconds/M.mechanicalTauS);
  state.t+=seconds;
  if(capture&&state.running){
   const elapsed=state.t-capture.at;
   for(let i=0;i<1001;i++)if(flightSeconds(i*.005)<=elapsed)trace[i]=capture.wave[i];
   if(elapsed>=flightSeconds(5))state.running=false;
  }
 }
 function read() {
  if(destroyed)throw Error('World destroyed');
  const cursor=km=>({distanceKm:km,flightUs:q(flightSeconds(km)*1e6,.01),
   returnMv:trace[Math.round(km/.005)],flag:trace[Math.round(km/.005)]===null?'WAIT':
    trace[Math.round(km/.005)]>=1920?'SAT':trace[Math.round(km/.005)]<=320?'LOW':'OK'});
  return {power:state.power,connected:state.connected,running:state.running,metrology:true,profile:true,
   direction:state.reverse?'END 2':'END 1',mode:!state.power?'POWER OFF':state.running?'BUSY':capture?'HOLD':'READY',
   input:M.inputs[state.input],inputIndex:state.input,referenceDb:state.referenceDb,pulseNs:state.pulseNs,wavelengthNm:850,groupIndex:1.496,
   launchKm:.5,rangeKm:5,temperatureC:q(temperatureC,.1),receiverTemperatureC:q(receiverTemperatureC,.1),radiusMm:q(radiusMm,.1),
   temperatureSetC:state.temperatureSetC,radiusSetMm:state.radiusSetMm,
   captureTemperatureC:capture?.temperatureC??null,captureReceiverTemperatureC:capture?.receiverTemperatureC??null,captureRadiusMm:capture?.radiusMm??null,
   monitorDb:capture?.sourceDb??null,cursorA:cursor(state.cursorAkm),cursorB:cursor(state.cursorBkm)};
 }
 // Waveform transport belongs to the renderer, not the observation/readout API.
 Object.defineProperty(read,'waveform',{value:()=>[...trace]});
 function answer(action) {
  active();keys(action,['action','attenuation'],'answer');
  if(action.action!=='answer')throw Error('Invalid answer');
  const attenuation=number(action.attenuation,-Number.MAX_VALUE,Number.MAX_VALUE,'attenuation');
  const correct=Math.abs(attenuation-device.attenuationDbKm)<=G.attenuationTolerance;
  state.result={correct,submitted:{attenuation},checks:{attenuation:correct}};
  state.phase=correct?'success':'failed';return structuredClone(state.result);
 }
 return {state,read,turn,press,advance,answer,destroy(){destroyed=true;}};
}
