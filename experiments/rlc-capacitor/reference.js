import {project} from '../shared/stage.js';
import {VOLTS} from '../rlc/physics.js';
import {KNOBS,SWITCHES} from '../rlc/geometry.js';
import {capacitorEstimate} from './metrology.js';
import {CAP_MODULE} from './assets.js';

export function createCapacitorPolicy(s,stage,view,read){
 const evidence=[];
 const front={action:'front'};
 const wait={action:'wait',seconds:.16};
 function click(action,id){
  const p=stage.controlPoint(id,view());
  if(!p)throw Error('Occluded control: '+id);
  return {action,...p};
 }
 function* set(id,value){
  const k=KNOBS[id],d=(value-s.knobs[k.link??id])/k.rate;
  const count=Math.ceil(Math.abs(d)/20);
  for(let i=0;i<count;i++)yield {...click('turn',id),turns:d/count};
 }
 function* select(id,value){
  const values=SWITCHES[id].values;
  const count=(values.indexOf(value)-values.indexOf(s.switches[id])+values.length)%values.length;
  for(let i=0;i<count;i++)yield click('press',id);
 }
 function inspect(point,zoom,horizontal=0,vertical=0){
  const v=view(),p=project(v,point);
  return {action:'look',horizontal:horizontal-v.horizontal,vertical:vertical-v.vertical,
   zoom:zoom/v.zoom,focus_x:p.x,focus_y:p.y};
 }
 function* measure(channel,frequency){
  yield* select('channel2',channel);
  yield* set('volts1',VOLTS.length-1);
  yield* set('volts2',VOLTS.length-1);
  yield wait;
  const peak=read().amplitudes;
  for(let i=0;i<2;i++){
   const index=VOLTS.findIndex(v=>peak[i]/v<=3.25);
   yield* set('volts'+(i+1),index<0?VOLTS.length-1:index);
  }
  yield wait;
  yield inspect([-95,-107,180],7.8);
  const result=read();
  evidence.push({source:'waveform',step:s.action_index,channel,frequency,...result});
  yield front;
  return result;
 }
 function* run(){
  yield inspect(CAP_MODULE.view,7.3,0,25);
  evidence.push({source:'module',step:s.action_index,shunt:100});
  yield front;
  if(!s.power)yield click('press','power');
  if(!s.output)yield click('press','output');
  if(!s.running)yield click('press','run');
  for(const [id,value]of Object.entries({
   mode:'TIME',trace:'DUAL',triggerSource:'CH1',triggerMode:'AUTO',
   slope:'+',coupling1:'DC',coupling2:'DC',wave:'SINE',
  }))yield* select(id,value);
  for(const [id,value]of Object.entries({
   vertical:0,horizontal:0,variable:1,focus:1,intensity:.8,triggerLevel:0,time:4,amplitude:3.5,resistance:0,
  }))yield* set(id,value);

  const rows=[];
  for(const frequency of [380,620,960]){
   yield* set('frequency',frequency);
   yield inspect([80,-104,55],7);
   const measured=Number(s.knobs.frequency.toFixed(1));
   evidence.push({source:'frequency',step:s.action_index,frequency:measured});
   yield front;
   const sense=yield* measure('SENSE',measured);
   const cap=yield* measure('CAP',measured);
   rows.push({frequency:measured,sense,cap});
  }
  const fit=capacitorEstimate(rows,100);
  s.referenceSummary={evidence,fit};
  yield {action:'answer',C:Number(fit.C.toPrecision(7)),ESR:Number(fit.ESR.toFixed(3))};
 }
 const iterator=run();
 return {next:()=>iterator.next().value??null};
}
