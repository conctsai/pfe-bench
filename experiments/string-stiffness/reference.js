import {project} from '../shared/stage.js';
import {LEFT,activeEnd,massZ} from '../string/geometry.js';
import {inferFilament,fitModeFrequency} from './metrology.js';

export function createStiffnessPolicy(s,stage,view,read,readMode){
 const evidence=[];
 const front={action:'front'};
 function click(action,id){
  const p=stage.controlPoint(id,view());
  if(!p)throw Error('Occluded control: '+id);
  return {action,...p};
 }
 function inspect(point,zoom,horizontal=0,vertical=0){
  const p=project(view(),point);
  return {action:'look',horizontal:horizontal-view().horizontal,vertical:vertical-view().vertical,
   zoom:zoom/view().zoom,focus_x:p.x,focus_y:p.y};
 }
 function* setFrequency(f){
  f=Math.round(f*100)/100;
  const difference=f-read().frequency;
  if(Math.abs(difference)<.005)return;
  const coarse=Math.abs(difference)>8;
  yield {...click('turn',coarse?'coarse':'frequency'),turns:difference/(coarse?20:1)};
 }
 function* sample(n,f){
  yield* setFrequency(f);
  yield {action:'wait',seconds:2};
  yield {action:'wait',seconds:2};
  return {step:s.action_index,frequency:read().frequency,amplitude:readMode(n)};
 }
 function* scan(n,lo,hi,spacing){
  const coarse=[];
  let peak=null;
  for(let f=lo;f<=hi;f+=spacing){
   const row=yield* sample(n,f);
   coarse.push(row);
   if(!peak||row.amplitude>peak.amplitude)peak=row;
   if(f>=peak.frequency+2*spacing&&row.amplitude<peak.amplitude*.55)break;
  }
  if(peak.amplitude<.2)throw Error('No visible resonance');
  const fine=[];
  for(const offset of [-2.1,-1.4,-.7,0,.7,1.4,2.1]){
   fine.push(yield* sample(n,peak.frequency+offset));
  }
  const frequency=fitModeFrequency(fine);
  if(Math.abs(frequency-peak.frequency)>3)throw Error('Unresolved resonance');
  yield* setFrequency(frequency);
  yield {action:'wait',seconds:2};
  yield {action:'wait',seconds:2};
  const center=(LEFT+activeEnd(s))/2;
  yield inspect([center,72.35,200],1.48,0,0);
  evidence.push({source:'mode',step:s.action_index,n,frequency,amplitude:readMode(n),coarse,fine});
  yield front;
  yield inspect([269,-260.6,-217],3.3,0,0);
  evidence.push({source:'frequency',step:s.action_index,n,frequency:read().frequency});
  yield front;
  return frequency;
 }

 function* run(){
  if(s.power)yield click('press','power');
  yield {...click('turn','lock'),turns:-1};
  yield click('pick','carriage');
  const travel=s.endX<=880?28:-28;
  yield {action:'move',right:travel,down:0,lift:0,frame:'world'};
  yield {action:'release'};
  yield {...click('turn','lock'),turns:1};
  yield inspect([activeEnd(s),-38,175],4.8,0,62);
  const length=(Math.round(activeEnd(s))-LEFT)/1000;
  evidence.push({source:'span',step:s.action_index,length});
  yield front;
  yield inspect([s.endX+20,-14.2,massZ(s)],4.5,0,0);
  const mass=Math.round(s.mass*1000)/1000;
  evidence.push({source:'mass',step:s.action_index,mass});
  yield front;
  if(s.drive<.0119)yield {...click('turn','drive'),turns:(.012-s.drive)/.005};
  yield click('press','power');
  const f1=yield* scan(1,5,56,1.5);
  const f3=yield* scan(3,Math.max(5,3*f1-1.2),Math.min(167,9*f1),2.1);
  const fit=inferFilament({length,mass,f1,f3});
  s.referenceSummary={evidence,length,mass,f1,f3,fit};
  yield {action:'answer',mu:Number(fit.mu.toPrecision(6)),B:Number(fit.B.toPrecision(6))};
 }
 const iterator=run();
 return {next:()=>iterator.next().value??null};
}
