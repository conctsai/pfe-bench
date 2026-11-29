import {moveProbe,probeContact} from './contacts.js';
import {common,keys,number} from '../shared/validate.js';
import {random} from '../optics/physics.js';
import {advanceMeters,meterReading,solveKelvin} from './physics.js';

export function createKelvinWorld(config){
 const seed=common(config,'kelvin-resistance'),rng=random(seed);
 const instrument=keys(config.instrument??{},['kind','sample'],'instrument');
 const kind=instrument.kind??'digital',sample=instrument.sample??(kind==='digital'?'strip':'ceramic');
 if(!['digital','analog'].includes(kind)||!['strip','ceramic'].includes(sample))throw Error('Invalid instrument');
 const initial=keys(config.initial??{},['resistance','leadPlus','leadMinus','sensePlus','senseMinus','emf2','emf4','zero','level','polarity','mode','range','power','sampleTemperatureC','leadTemperatureC','thermalOhm','leadThermalOhm','thermalTauS','leadThermalTauS','sampleAlpha','leadAlpha','voltageGain','emfDriftMVperS','seebeckMVperC','reference','manualContacts','inputOhm','thermalCouplingWperK','noiseMV','noiseA'],'initial');
 const setting=(key,lo,hi)=>{const fallback=lo+(hi-lo)*rng();return number(initial[key]??fallback,lo,hi,key);};
 const s={task:'kelvin-resistance',seed,instrument:{kind,sample},resistance:setting('resistance',.025,.078),
  leadPlus:setting('leadPlus',.028,.108),leadMinus:setting('leadMinus',.026,.096),sensePlus:setting('sensePlus',.08,.36),
  senseMinus:setting('senseMinus',.08,.36),emf2:setting('emf2',-.55,.55)/1000,emf4:setting('emf4',-.44,.44)/1000,
  zero:setting('zero',-.65,.65),level:setting('level',0,1),polarity:initial.polarity??1,mode:initial.mode??'4W',range:initial.range??100,
  power:initial.power??false,meters:{current:{position:0,velocity:0},voltage:{position:0,velocity:0}},
  time:0,action_index:0,phase:'active',result:null,clicks:[]};
 const spec={sampleTemperatureC:[20,180,20],leadTemperatureC:[20,180,20],thermalOhm:[0,3000,0],leadThermalOhm:[0,1500,0],thermalTauS:[1,120,20],leadThermalTauS:[1,120,30],sampleAlpha:[0,.015,0],leadAlpha:[0,.008,0],voltageGain:[.75,1.3,1],emfDriftMVperS:[-.1,.1,0],seebeckMVperC:[-.5,.5,0],thermalCouplingWperK:[0,.001,0],noiseMV:[0,.2,0],noiseA:[0,.001,0]};
 for(const [key,[lo,hi,fallback]] of Object.entries(spec))s[key]=number(initial[key]??fallback,lo,hi,key);
 s.noisePhase=2*Math.PI*rng();
 s.manualContacts=initial.manualContacts??false;if(typeof s.manualContacts!=='boolean')throw Error('Invalid manualContacts');
 s.inputOhm=number(initial.inputOhm??(kind==='analog'?8200:1e7),1000,1e8,'inputOhm');
 s.probes={plus:{position:s.manualContacts?[-230,215,35]:[-72,129,50],pitch:0,roll:0},minus:{position:s.manualContacts?[180,230,35]:[8,129,50],pitch:0,roll:0}};s.heldProbe=null;
 s.reference=initial.reference??false;if(typeof s.reference!=='boolean')throw Error('Invalid reference switch');
 if(![1,-1].includes(s.polarity)||!['2W','4W'].includes(s.mode)||![100,300].includes(s.range)||typeof s.power!=='boolean')throw Error('Invalid switch state');
 function turn(id,turns){
  if(id==='drive')s.level=Math.min(1,Math.max(0,s.level+turns*1.45));
  if(id==='range'&&Math.abs(turns)>.04)s.range=turns>0?300:100;
 }
 function press(id){
  if(id==='reference')s.reference=!s.reference;
  if(id==='power')s.power=!s.power;
  if(id==='polarity')s.polarity*=-1;
  if(id==='mode')s.mode=s.mode==='4W'?'2W':'4W';
 }
 function answer(a){
  const errors={R:Math.abs(a.R-s.resistance*1000),R_leads:Math.abs(a.R_leads-(s.leadPlus+s.leadMinus)*1000)};
  const tolerance={R:Math.max(1,.02*s.resistance*1000),R_leads:Math.max(2,.018*(s.leadPlus+s.leadMinus)*1000)};
  const ok=Object.keys(errors).every(key=>Number.isFinite(errors[key])&&errors[key]<=tolerance[key]);
  s.phase=ok?'success':'failure';s.result={score:Number(ok),errors,tolerance,submitted:a};
 }
 function pick(id){if(id==='probe-plus'||id==='probe-minus')s.heldProbe=id==='probe-plus'?'plus':'minus';}
 function move(delta){if(s.heldProbe)moveProbe(s.probes[s.heldProbe],delta,Object.entries(s.probes).filter(([id])=>id!==s.heldProbe).map(([,p])=>p));}
 function rotate(a){if(s.heldProbe){const p=s.probes[s.heldProbe];p.pitch=Math.max(-20,Math.min(20,p.pitch+(a.pitch??0)));p.roll=Math.max(-20,Math.min(20,p.roll+(a.roll??0)));p.yaw=(p.yaw??0)+(a.yaw??0);}}
 function release(){s.heldProbe=null;}
 return {state:s,turn,press,pick,move,rotate,release,advance:seconds=>advanceMeters(s,seconds),answer,read:()=>meterReading(s),measurement:()=>solveKelvin(s),destroy(){}};
}
