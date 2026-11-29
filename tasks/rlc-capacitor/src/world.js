import {common,keys,number} from '../shared/validate.js';
import {random} from '../optics/physics.js';
import {KNOBS,SWITCHES,CURSOR,clearanceAudit} from './geometry.js';
import {traceTransfer} from '../rlc-capacitor/metrology.js';
import {TAU,TIMES,VOLTS,clamp,makeSegment,at,evolve,settings,acquire,traces,traceReadback} from './physics.js';
export function createRlcWorld(config){
 const capacitor=config.task==='rlc-capacitor',task=capacitor?'rlc-capacitor':'rlc';
 const seed=common(config,task),rng=random(seed);
 const instrument=keys(config.instrument??{},capacitor?['kind','package']:['kind'],'instrument');
 const initial=keys(config.initial??{},['L','R','C','phase','knobs','switches','power','output',...(capacitor?['ESR']:[])],'initial');
 const kind=instrument.kind??'analog',housing=instrument.package??(kind==='analog'?'can':'potted');
 if(!['analog','digital'].includes(kind)||(capacitor&&!['can','potted'].includes(housing)))throw Error('Invalid instrument');
 const circuit={
  L:number(initial.L??(.06+rng()*.12),.04,.22,'L'),
  R:number(initial.R??(25+rng()*55),15,100,'R'),
  C:number(initial.C??(capacitor?(.65+1.2*rng())*1e-6:1e-6),.5e-6,2e-6,'C'),sense:100,source:50,
 };
 if(capacitor)circuit.ESR=number(initial.ESR??(20+45*rng()),12,70,'ESR');
 const s={task,seed,instrument:capacitor?{kind,package:housing}:{kind},circuit,knobs:{time:5,volts1:6,volts2:5,triggerLevel:2+rng(),variable:.3+rng()*.3,vertical:-1+rng()*2,horizontal:-1+rng()*2,focus:.25,intensity:.4,frequency:120+rng()*200,frequencyFine:0,amplitude:2.5,resistance:80+rng()*160,trimSense:-.8,trimCap:.8},switches:{coupling1:'GND',coupling2:'DC',mode:'XY',trace:'CH1',triggerSource:'CH2',triggerMode:'AUTO',slope:'+',wave:'SINE',channel2:'SENSE',calibration:'MEAS',cursor:'OFF'},cursors:{X:[-2,2],Y:[-1,1]},cursorShaft:[0,0],power:initial.power??true,output:initial.output??false,running:true,time:0,drivePhase:number(initial.phase??rng()*TAU,-1000,1000,'phase'),driveEpoch:0,stateVector:[0,0],pickupState:[0,0,0],history:[],held:null,action_index:0,phase:'active',result:null,clicks:[],evidence:[],capture:null,acquisitionRevision:0,acquisitionSince:0};
 if(typeof s.power!=='boolean'||typeof s.output!=='boolean')throw Error('Invalid power/output');
 for(const[id,v]of Object.entries(keys(initial.knobs??{},Object.keys(KNOBS),'knobs'))){const k=KNOBS[id];if(k.link)throw Error('Use frequency initial knob');s.knobs[id]=number(v,k.min??0,id==='time'?TIMES.length-1:id.startsWith('volts')?VOLTS.length-1:k.max,id);}
 for(const[id,v]of Object.entries(keys(initial.switches??{},Object.keys(SWITCHES),'switches'))){if(!SWITCHES[id].values.includes(v))throw Error('Invalid '+id);s.switches[id]=v;}
 s.cursorShaft=[s.knobs.focus/KNOBS.focus.rate,s.knobs.intensity/KNOBS.intensity.rate];s.shaftTurns={frequency:s.knobs.frequency/100,frequencyFine:0};s.history.push(makeSegment(s,0,[0,0]));s.capture=acquire(s);
 function save(){s.evidence.push({step:s.action_index,time:s.time,settings:settings(s),readback:traceReadback(s),frequency:Number(s.knobs.frequency.toFixed(1)),resistance:Number(s.knobs.resistance.toFixed(1))});if(s.evidence.length>1500)s.evidence.splice(0,300);}
 function change(fn){const sample=at(s,s.time),vector=sample.state,phase=(s.drivePhase+TAU*s.knobs.frequency*(s.time-s.driveEpoch))%TAU;fn();s.pickupState=sample.pickups;s.drivePhase=phase;s.driveEpoch=s.time;s.history.push(makeSegment(s,s.time,vector));s.stateVector=vector;}
 function turn(id,turns){
  const k=KNOBS[id];if(!k)return;
  const cursorIndex=id==='focus'?0:id==='intensity'?1:-1;
  if(capacitor&&cursorIndex>=0&&s.switches.cursor!=='OFF'){
   const axis=s.switches.cursor,limit=CURSOR.limits[axis],old=s.cursors[axis][cursorIndex],v=clamp(old+turns*CURSOR.pitch,-limit,limit);
   s.cursors[axis][cursorIndex]=v;s.cursorShaft[cursorIndex]+=(v-old)/CURSOR.pitch;save();return;
  }
  const key=k.link??id,old=s.knobs[key],v=clamp(old+turns*k.rate,k.min??0,id==='time'?TIMES.length-1:id.startsWith('volts')?VOLTS.length-1:k.max);
  if(['frequency','amplitude','resistance'].includes(key))change(()=>s.knobs[key]=v);else s.knobs[key]=v;
  if(key==='frequency')s.shaftTurns[id]+=(v-old)/k.rate;if(cursorIndex>=0)s.cursorShaft[cursorIndex]+=(v-old)/k.rate;
  if(v!==old&&!['focus','intensity','vertical','horizontal'].includes(key)){s.acquisitionRevision++;s.acquisitionSince=s.time;}save();
 }
 function press(id){if(id==='power')s.power=!s.power;else if(id==='output')change(()=>s.output=!s.output);else if(id==='run'&&kind==='digital')s.running=!s.running;else if(SWITCHES[id]){const k=SWITCHES[id],next=k.values[(k.values.indexOf(s.switches[id])+1)%k.values.length];if(id==='wave'||id==='calibration')change(()=>s.switches[id]=next);else s.switches[id]=next;}if(id==='output'||(SWITCHES[id]&&!['trace','mode','cursor'].includes(id))){s.acquisitionRevision++;s.acquisitionSince=s.time;}save();}
 function advance(dt){evolve(s,dt);if(s.running||kind==='analog')s.capture=acquire(s);save();}
 function answer(a){
  if(capacitor){
   const errors={C:Math.abs(a.C/circuit.C-1),ESR:Math.abs(a.ESR-circuit.ESR)};
   const tolerance={C:.025,ESR:Math.max(1,.06*circuit.ESR)};
   const ok=errors.C<=tolerance.C&&errors.ESR<=tolerance.ESR;
   s.result={submitted:a,errors,tolerance,score:Number(ok)};
   s.phase=ok?'success':'failure';return;
  }
  const errors={L:Math.abs(a.L-circuit.L)/circuit.L,R:Math.abs(a.R-circuit.R)},tolerance={L:.025,R:Math.max(1,.05*circuit.R)},ok=[a.L,a.R].every(Number.isFinite)&&errors.L<=tolerance.L&&errors.R<=tolerance.R;
  s.result={submitted:a,errors,tolerance,score:ok?1:0};s.phase=ok?'success':'failure';
 }
 save();return {state:s,turn,press,advance,answer,traces:()=>traces(s),readback:()=>traceReadback(s),readTransfer:()=>traceTransfer(traces(s),settings(s),Number(s.knobs.frequency.toFixed(1))),audit:clearanceAudit,destroy(){}};
}
