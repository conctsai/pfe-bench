import {common,keys,number} from '../shared/validate.js';
import {H} from './hay-geometry.js';
import {clamp,quantize} from './hay-physics.js';
import {K,coupledPhasors,inputEnergy,visibleRMS} from './hay-coupled-physics.js';
import {substitutionPhasors} from './hay-substitution.js';
import {createLegacyHayWorld} from './hay-world-legacy.js';

const MAX=Number.MAX_VALUE;
export function createHayWorld(config) {
 if(!config.instrument?.hardening)return createLegacyHayWorld(config);
 const seed=common(config,'ac-inductance');
 keys(config.instrument,['variant','hardening'],'instrument');
 if(config.instrument.variant!=='hay-bridge'||config.instrument.hardening!==true)
  throw Error('Invalid Hay hardening');
 const initial=keys(config.initial??{},
  ['rsOhm','capUF','frequencyHz','power','range','tanDelta','capScale','floorMV'],'initial');
 let a=seed>>>0;
 const rng=()=>{
  a=(a+0x6D2B79F5)>>>0;let z=a;
  z=Math.imul(z^(z>>>15),z|1);z^=z+Math.imul(z^(z>>>7),z|61);
  return ((z^(z>>>14))>>>0)/4294967296;
 };
 // Preserve the original specimen family and first two seeded draws.
 const L=100+80*rng(),R=35+20*rng(),cpNF=7+4*rng(),caNF=180+60*rng();
 const noisePhase=2*Math.PI*rng(),cbNF=130+60*rng();
 const tanDelta=quantize(number(initial.tanDelta??.012,0,.03,'tanDelta'),0,.03,.001);
 const capScale=quantize(number(initial.capScale??1.075,.9,1.1,'capScale'),.9,1.1,.001);
 const floor=number(initial.floorMV??.19,.01,.5,'floorMV');
 const controls={
  rs:['rsOhm',H.rsMin,H.rsMax,H.rsPitch,H.rsResolution],
  cap:['capUF',H.capMin,H.capMax,H.capPitch,H.capResolution],
  frequency:['frequencyHz',H.frequencyMin,H.frequencyMax,H.frequencyPitch,H.frequencyResolution]
 };
 const s={phase:'active',action_index:0,clicks:[],result:null,variant:'hay-bridge',
  hardening:true,t:0,power:initial.power??false,range:initial.range??0,input:0,
  rmsMV:0,overload:false,winding:{},tanDelta,capScale,temperatureC:44.4,
  collarMM:0,held:null,specimen:0,band:0,bath:false,bathC:32,
  thermometerC:44,signedMV:0};
 if(typeof s.power!=='boolean')throw Error('Invalid power');
 number(s.range,0,3,'range');s.range=Math.round(s.range);
 s.winding.range=s.range;s.winding.input=0;s.winding.specimen=0;
 s.winding.coolant=(s.bathC-5)/2;
 const defaults={rsOhm:140,capUF:.11,frequencyHz:1800},shaft={};
 for(const [id,[field,lo,hi,pitch,q]]of Object.entries(controls)) {
  shaft[id]=number(initial[field]??defaults[field],lo,hi,field);
  s[field]=quantize(shaft[id],lo,hi,q);s.winding[id]=(shaft[id]-lo)/pitch;
 }
 let temperature=44,energy,directRe=0,directIm=0,destroyed=false;
 const settings=()=>({...s,L,R,cpNF,caNF,cbNF,temperatureC:temperature});
 const bridgeSettings=()=>({...settings(),frequencyHz:s.frequencyHz*(s.band?10:1)});
 energy=inputEnergy(bridgeSettings(),floor);
 const alive=()=>{if(destroyed)throw Error('World destroyed');};
 const active=()=>{alive();if(s.phase!=='active')throw Error('Session ended');};
 function publish() {
  s.temperatureC=Number((Math.round((temperature+K.probeOffsetC)*10)/10).toFixed(1));
  s.thermometerC=Number((Math.round(temperature*10)/10).toFixed(1));
  Object.assign(s,visibleRMS(energy,K.rangeMV[s.range],s.t,noisePhase));
  const direct=s.input===3?directRe:directIm;
  const noise=.02*(.6*Math.sin(2*Math.PI*.73*s.t+noisePhase)+
   .4*Math.sin(2*Math.PI*1.19*s.t+2*noisePhase));
  const raw=direct+K.detectorZeroMV+noise,range=K.rangeMV[s.range],q=range/10000;
  s.signedMV=Number((Math.round(clamp(raw,-range,range)/q)*q).toFixed(4));
  if(s.input>=3)s.overload=Math.abs(raw)>range;
 }
 function read() {
  alive();
  return {power:s.power,rsOhm:s.rsOhm,capUF:s.capUF,frequencyHz:s.frequencyHz,
   rmsMV:s.rmsMV,overload:s.overload,rangeMV:K.rangeMV[s.range],input:s.input,
   temperatureC:s.temperatureC,thermometerC:s.thermometerC,
   collarMM:Math.round(s.collarMM),signedMV:s.signedMV,
   specimen:s.specimen,band:s.band,bath:s.bath,bathC:s.bathC};
 }
 function turn(id,turns) {
  active();number(turns,-MAX,MAX,'turns');
  if(id==='range'||id==='input'||id==='specimen') {
   s[id]=Math.round(clamp(s[id]+turns,0,id==='range'?3:4));
   s.winding[id]=s[id];publish();return;
  }
  if(id==='coolant'){
   s.bathC=quantize(s.bathC+turns*2,5,50,.1);
   s.winding.coolant=(s.bathC-5)/2;return;
  }
  const c=controls[id];if(!c)return;
  const [field,lo,hi,pitch,q]=c;
  shaft[id]=clamp(shaft[id]+clamp(turns,(lo-shaft[id])/pitch,(hi-shaft[id])/pitch)*pitch,lo,hi);
  s[field]=quantize(shaft[id],lo,hi,q);s.winding[id]=(shaft[id]-lo)/pitch;
 }
 function press(id) {
  active();
  if(id==='power')s.power=!s.power;
  if(id==='bath')s.bath=!s.bath;
  if(id==='band')s.band=1-s.band;
 }
 function pick(id) {active();s.held=id==='collar'?'collar':null;}
 function move(delta) {
  active();
  if(s.held==='collar')s.collarMM=clamp(s.collarMM+delta[0],0,H.collarTravelMM);
 }
 function rotate() {active();}
 function release() {active();s.held=null;}
 function advance(seconds) {
  active();number(seconds,0,1e6-s.t,'seconds');
  const steps=Math.ceil(seconds/.005),dt=steps?seconds/steps:0;
  // Temperature and the square-law RC detector share physical time. Fixed
  // substeps keep split waits invariant at the native readout resolution.
  for(let i=0;i<steps;i++) {
   const direct=substitutionPhasors(settings());
   const heat=s.input>=3?direct.heat:coupledPhasors(bridgeSettings()).heat;
   const equilibrium=(s.bath?s.bathC:K.ambientC)+(s.bath?.5:K.thermalKPerW)*heat;
   temperature+=(equilibrium-temperature)*-Math.expm1(-dt/(s.bath?4:K.thermalTauS));
   const target=inputEnergy(bridgeSettings(),floor);
   energy+=(target-energy)*-Math.expm1(-dt/H.detectorTauS);
   const relax=-Math.expm1(-dt/H.detectorTauS);
   directRe+=(direct.detected.re-directRe)*relax;
   directIm+=(direct.detected.im-directIm)*relax;
  }
  s.t+=seconds;publish();
 }
 function answer(a) {
  active();keys(a,['action','L','R'],'answer');
  if(a.action!==undefined&&a.action!=='answer')throw Error('Invalid answer action');
  const l=number(a.L,-MAX,MAX,'L'),r=number(a.R,-MAX,MAX,'R');
  const correct=Math.abs(l-L)<=Math.max(2,.03*L)&&Math.abs(r-R)<=Math.max(4,.03*R);
  s.result={correct,submitted:{L:l,R:r}};s.phase=correct?'success':'failed';
  return structuredClone(s.result);
 }
 publish();
 return {state:s,read,turn,press,pick,move,rotate,release,advance,answer,destroy(){destroyed=true;}};
}
