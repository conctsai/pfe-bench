import {project} from '../shared/stage.js';
import {RACK} from './geometry.js';
import {inferStepTimes} from './step-physics.js';

export const INSTRUMENT_VIEW={horizontal:0,vertical:3,zoom:3.2,target:[-53,-177.7,87]};

export function createStepPolicy(s,stage,view,read){
 const front={action:'front'},samples=[],chapters=[];
 function click(action,id){
  const p=stage.controlPoint(id,view());
  if(!p)throw Error('Occluded control: '+id);
  return {action,...p};
 }
 function inspect({target,zoom,horizontal,vertical}){
  const v=view(),p=project(v,target);
  return {action:'look',horizontal:horizontal-v.horizontal,vertical:vertical-v.vertical,
   zoom:zoom/v.zoom,focus_x:p.x,focus_y:p.y};
 }
 function* travel(id,to){
  for(let i=0;i<8;i++){
   const p=s.probes[id].pose;
   const d=['x','y','z'].map((k,j)=>to[j]===null?0:to[j]-p[k]),norm=Math.hypot(...d);
   if(norm<.015)return;
   const f=Math.min(1,220/norm);
   yield {action:'move',right:d[0]*f,down:d[1]*f,lift:d[2]*f,frame:'world'};
  }
  throw Error('Probe travel blocked: '+id);
 }
 function* place(id,x,y,z){
  yield click('pick',id);
  yield* travel(id,[null,null,162]);
  const p=s.probes[id].pose;
  if(Math.abs(p.pitch)+Math.abs(p.yaw)+Math.abs(p.roll)>1e-7)
   yield {action:'rotate',pitch:-p.pitch,yaw:-p.yaw,roll:-p.roll};
  yield* travel(id,[x,y,162]);
  yield* travel(id,[x,y,z]);
  yield {action:'release'};
 }

 function* run(){
  const R=s.baths.find(b=>b.id==='R'),H=s.baths.find(b=>b.id==='H');
  const cold=s.probes.cold.pose,hot=s.probes.hot.pose;
  if(Math.hypot(cold.x-R.x,cold.y-R.y)>2||cold.z>99)yield* place('cold',R.x,R.y,30);
  if(Math.hypot(hot.x-H.x,hot.y-H.y)<38&&hot.z<108)
   yield* place('hot',...RACK.hot,20);
  if(!s.power)yield click('press','power');
  // Equilibrate the actual probe in the reference reservoir, not by resetting it.
  yield* place('cold',...RACK.cold,20);
  yield* place('hot',R.x,R.y,32);yield inspect(INSTRUMENT_VIEW);
  let previous=read().voltage;
  for(let j=0;j<50;j++){
   yield {action:'wait',seconds:2};const now=read().voltage;
   if(j>15&&Math.abs(now-previous)<.002)break;previous=now;
  }
  yield front;
  yield* place('hot',...RACK.hot,20);
  yield* place('cold',R.x,R.y,30);
  yield {action:'wait',seconds:2};
  yield inspect(INSTRUMENT_VIEW);
  chapters.push({source:'baseline',step:s.action_index});
  const initial=read().voltage;
  yield front;
  yield click('press','timer:reset');
  yield* place('hot',H.x,H.y,32);
  yield inspect({target:[H.x,H.y-14,102],zoom:3.9,horizontal:18,vertical:40});
  chapters.push({source:'immersion',step:s.action_index});
  yield front;
  yield click('press','timer:start');
  yield inspect(INSTRUMENT_VIEW);
  samples.push({step:s.action_index,voltage:initial,clock:read().clock});
  for(let n=0;n<210;n++){
   const last=samples.at(-1),seconds=last.clock<8?.2:last.clock<25?.4:1;
   yield {action:'wait',seconds};
   const row={step:s.action_index,...read()};
   samples.push(row);
   const early=samples.findLast(r=>r.clock<=row.clock-8);
   if(early&&row.clock>=20&&Math.abs(row.voltage-early.voltage)<=.00501)break;
  }
  const fit=inferStepTimes(samples);
  yield front;
  yield click('press','timer:start');
  yield inspect(INSTRUMENT_VIEW);
  chapters.push({source:'plateau',step:s.action_index});
  s.referenceSummary={samples,chapters,fit};
  yield {action:'answer',t50:Number(fit.t50.toFixed(3)),t90:Number(fit.t90.toFixed(3))};
 }
 const iterator=run();
 return {next:()=>iterator.next().value??null};
}
