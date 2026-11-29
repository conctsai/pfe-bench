import {project} from '../shared/stage.js';
import {TIMER_VIEW} from './scale.js';
import {angleReading,timerReading,estimateDamping} from './estimate.js';

export function createDampingPolicy(s,stage,view){
 const front={action:'front'},samples=[],chapters=[];
 const interval=.1;
 function click(action,id){
  const point=stage.controlPoint(id,view());
  if(!point)throw Error('Control is occluded: '+id);
  return {action,...point};
 }
 function* run(){
  yield click('pick','bob');
  if(Math.abs(s.position[1])>.01||Math.abs(angleReading(s.position))<12){
   const theta=18*Math.PI/180,target=[s.length*Math.sin(theta),0,1000-s.length*Math.cos(theta)];
   for(let n=0;n<5;n++){
    const d=target.map((x,i)=>x-s.position[i]),span=Math.max(...d.map(Math.abs));
    if(span<.01)break;
    const scale=Math.min(1,230/span);
    yield {action:'move',right:d[0]*scale,down:d[1]*scale,lift:d[2]*scale,frame:'world'};
   }
  }
  yield click('press','timer:reset');
  chapters.push({source:'angle',step:s.action_index});
  const start=timerReading(s.clock,s.instrument.timer);
  yield click('press','timer:start');
  yield {action:'release'};
  chapters.push({source:'release',step:s.action_index});
  samples.push({time:0,deg:angleReading(s.position),step:s.action_index});
  for(let i=1;i<=238;i++){
   yield {action:'wait',seconds:interval};
   samples.push({time:i*interval,deg:angleReading(s.position),step:s.action_index});
  }
  yield click('press','timer:start');
  const elapsed=timerReading(s.clock,s.instrument.timer)-start;
  const v=view(),target=project(v,TIMER_VIEW.target);
  yield {action:'look',horizontal:-v.horizontal,vertical:-v.vertical,zoom:TIMER_VIEW.zoom/v.zoom,focus_x:target.x,focus_y:target.y};
  chapters.push({source:'timer',step:s.action_index});
  const fit=estimateDamping(samples,elapsed);
  for(const [source,t] of [['early',3.2],['late',17.2]]){
   const peak=fit.peaks.reduce((best,row)=>Math.abs(row.time-t)<Math.abs(best.time-t)?row:best);
   const sample=samples.reduce((best,row)=>Math.abs(row.time-peak.time)<Math.abs(best.time-peak.time)?row:best);
   chapters.push({source,step:sample.step});
  }
  s.referenceSummary={fit,elapsed,samples,chapters};
  yield front;
  yield {action:'answer',gamma:Number(fit.gamma.toFixed(5))};
 }
 const iterator=run();
 return {next:()=>iterator.next().value??null};
}
