import {common,keys,number} from '../shared/validate.js';
import {random,clamp} from '../optics/physics.js';
import {KNOBS,SWITCHES,clearanceAudit} from './geometry.js';
import {TIMES,VOLTS,TAU,settings,referencePhase,voltage,steadyVoltage,acquire,traces,traceReadback} from './physics.js';
import {BANK_TASK,createBanks} from './banks.js';
export function createOscilloscopeWorld(config){
 const bankTask=config.task===BANK_TASK,seed=common(config,bankTask?BANK_TASK:'oscilloscope'),rng=random(seed);
 const instrument=keys(config.instrument??{},['kind'],'instrument'),kind=instrument.kind??'analog';
 if(!['analog','digital'].includes(kind))throw Error('Invalid instrument kind');
 const signalFields=bankTask?['signals','ratios','sourceA','sourceB']:['frequency','amplitude','offset','phase','referenceFrequency'];
 const initial=keys(config.initial??{},[...signalFields,'knobs','switches','power'],'initial');
 const banks=bankTask?createBanks(initial,rng):null;
 const signal=banks?banks.signals[banks.a]:{
  frequency:number(initial.frequency??(80+rng()*1720),50,2000,'frequency'),
  amplitude:number(initial.amplitude??(.8+rng()*2.1),.7,4,'amplitude'),
  offset:number(initial.offset??((rng()-.5)*1.2),-1.5,1.5,'offset'),
  phase:number(initial.phase??rng()*TAU,-1000,1000,'phase'),
 };
 const s={task:config.task,seed,instrument:{kind},signal,...(banks?{banks}:{}),knobs:{time:1,volts1:6,volts2:5,triggerLevel:3.5+rng(),variable:.1+rng()*.3,vertical:2.5+rng(),horizontal:-2+rng()*3,focus:.15+rng()*.15,intensity:.25+rng()*.2,frequency:banks?banks.references[banks.b].frequency:number(initial.referenceFrequency??(400+rng()*500),10,4000,'referenceFrequency'),frequencyFine:0,amplitude:1.6,phase:0},switches:{coupling1:'GND',coupling2:'DC',mode:'XY',trace:'CH1',triggerSource:'EXT',triggerMode:'AUTO',slope:rng()<.5?'+':'−',probe:rng()<.5?'×1':'×10'},power:initial.power??true,running:true,time:0,held:null,action_index:0,phase:'active',result:null,clicks:[],evidence:[],referenceHistory:[],couplingTransient:{1:null,2:null},capture:null};
 if(typeof s.power!=='boolean')throw Error('Invalid power');
 for(const [id,value]of Object.entries(keys(initial.knobs??{},Object.keys(KNOBS),'knobs'))){const k=KNOBS[id],max=id==='time'?TIMES.length-1:id.startsWith('volts')?VOLTS.length-1:k.max;if(k.link)throw Error('Use frequency initial knob');s.knobs[id]=number(value,k.min??0,max,id);}
 for(const [id,value]of Object.entries(keys(initial.switches??{},Object.keys(SWITCHES),'switches'))){if(!SWITCHES[id].values.includes(value))throw Error('Invalid '+id);s.switches[id]=value;}
 if(banks){
  const selected=banks.references[banks.b];
  selected.frequency=number(s.knobs.frequency,selected.min,selected.max,'active reference frequency');
  for(const band of banks.references)band.shaftTurns={frequency:band.frequency/KNOBS.frequency.rate,frequencyFine:0};
 }
 s.shaftTurns=banks?banks.references[banks.b].shaftTurns:{frequency:s.knobs.frequency/KNOBS.frequency.rate,frequencyFine:0};
 s.referenceHistory.push({time:-1000,phase:-1000*TAU*s.knobs.frequency,frequency:s.knobs.frequency});
 s.capture=acquire(s);
 function save(){s.evidence.push({step:s.action_index,time:s.time,settings:settings(s),switches:{...s.switches},readback:traceReadback(s),sourceHz:Number(s.knobs.frequency.toFixed(1))});if(s.evidence.length>1500)s.evidence.splice(0,300);}
 function turn(id,turns){const k=KNOBS[id];if(!k)return;const key=k.link??id,min=k.min??0,max=id==='time'?TIMES.length-1:id.startsWith('volts')?VOLTS.length-1:k.max;
  if(key==='frequency'){
   const phase=referencePhase(s,s.time),old=s.knobs.frequency,band=banks?.references[banks.b];
   s.knobs.frequency=clamp(old+turns*k.rate,band?.min??min,band?.max??max);
   const actualTurns=(s.knobs.frequency-old)/k.rate;
   s.shaftTurns[id]+=actualTurns;
   s.knobs.frequencyFine+=id==='frequencyFine'?actualTurns:0;
   if(band){
    band.frequency=s.knobs.frequency;
    band.frequencyFine=s.knobs.frequencyFine;
   }
   s.referenceHistory.push({time:s.time,phase,frequency:s.knobs.frequency});
  }
  else s.knobs[id]=clamp(s.knobs[id]+turns*k.rate,min,max);save();
 }
 function press(id){
  if(id==='power'){s.power=!s.power;if(s.power)s.capture=acquire(s);save();return;}
  if(id==='run'&&kind==='digital'){s.running=!s.running;save();return;}
  if(banks&&id==='sourceA'){
   const old=voltage(s,1,s.time);
   banks.a=(banks.a+1)%banks.signals.length;
   s.signal=banks.signals[banks.a];
   banks.inputHistory.push({time:s.time,index:banks.a});
   if(s.switches.coupling1==='AC')s.couplingTransient[1]={time:s.time,kick:old-steadyVoltage(s,1,s.time)};
   save();return;
  }
  if(banks&&id==='sourceB'){
   const phase=referencePhase(s,s.time);
   banks.b=(banks.b+1)%banks.references.length;
   const band=banks.references[banks.b];
   s.knobs.frequency=band.frequency;
   s.knobs.frequencyFine=band.frequencyFine;
   s.shaftTurns=band.shaftTurns;
   s.referenceHistory.push({time:s.time,phase,frequency:band.frequency});
   save();return;
  }
  const k=SWITCHES[id];if(!k)return;const ch=id==='coupling1'?1:id==='coupling2'?2:0,old=ch?voltage(s,ch,s.time):0;s.switches[id]=k.values[(k.values.indexOf(s.switches[id])+1)%k.values.length];
  if(ch){s.couplingTransient[ch]=s.switches[id]==='AC'?{time:s.time,kick:old-steadyVoltage(s,ch,s.time)}:null;}save();
 }
 function advance(dt){s.time+=dt;if(s.running||kind==='analog')s.capture=acquire(s);save();}
 function answer(a){
  let errors,ok;
  if(banks){
   errors=Object.fromEntries(banks.signals.map(({frequency},i)=>{
    const key='f'+(i+1),value=a[key];
    return [key,Number.isFinite(value)?Math.abs(value-frequency)/frequency:null];
   }));
   ok=Object.values(errors).every(error=>error!==null&&error<=.01);
  }else{
   errors={f:Math.abs(a.f-s.signal.frequency)/s.signal.frequency,Vpp:Math.abs(a.Vpp-2*s.signal.amplitude)/(2*s.signal.amplitude),offset:Math.abs(a.offset-s.signal.offset)};
   ok=[a.f,a.Vpp,a.offset].every(Number.isFinite)&&errors.f<=.01&&errors.Vpp<=.03&&errors.offset<=.05;
  }
  s.result={submitted:a,errors,score:ok?1:0};s.phase=ok?'success':'failure';
 }
 save();return {state:s,turn,press,advance,answer,traces:()=>traces(s),readback:()=>traceReadback(s),audit:()=>clearanceAudit(bankTask),destroy(){}};
}
