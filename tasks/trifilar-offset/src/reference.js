import {project} from '../shared/stage.js';
import {geometry} from '../trifilar/physics.js';
import {CLOCK,PLATE} from './geometry.js';
import {calibrationReading,measurePair} from './measurement.js';

export function createOffsetPolicy(s,renderer,view,readClock){
 const queue=[],rows=[];
 let phase='start',waits=0;
 const front=()=>queue.push({action:'front'});
 const click=(action,id,extra={})=>queue.push({kind:'click',action,id,extra});
 const inspect=(point,zoom,horizontal,vertical)=>queue.push({kind:'inspect',point,zoom,horizontal,vertical});
 const fixture=()=>inspect([0,-45,geometry(s).z+7],2.95,-23,35);
 const timer=()=>inspect(CLOCK,4.7,0,6);

 function setStop(first){
  front();fixture();
  click('pick','platform');
  queue.push({kind:'zero'},{action:'release'});
  click('turn','dock',{turns:10});
  click('turn','offset',{turns:first?-20:20});
  front();fixture();
  click('turn','dock',{turns:-10});
  click('pick','platform');
  queue.push({action:'rotate',pitch:0,yaw:0,roll:2},{action:'release'});
  front();
  inspect([155,0,geometry(s).z+16],1.8,10,16);
  click('press','timer:reset');
  click('press','timer:start');
  waits=0;
 }
 return {next(){for(;;){
  if(queue.length){
   const q=queue.shift();
   if(q.kind==='click'){
    const p=renderer.controlPoint(q.id,view());
    if(!p)throw Error('Occluded '+q.id);
    return {action:q.action,...p,...q.extra};
   }
   if(q.kind==='zero')return {action:'rotate',pitch:0,yaw:0,roll:-s.theta*180/Math.PI};
   if(q.kind==='inspect'){
    const v=view(),p=project(v,q.point);
    return {action:'look',horizontal:q.horizontal-v.horizontal,vertical:q.vertical-v.vertical,zoom:q.zoom/v.zoom,focus_x:p.x,focus_y:p.y};
   }
   return q;
  }
  if(phase==='start'){
   inspect(PLATE,5,0,5);
   setStop(true);
   phase='measure';
   continue;
  }
  if(phase==='measure'){
   if(readClock().cycles<10){
    if(++waits>30)throw Error('Photogate did not detect oscillation');
    return {action:'wait',seconds:2};
   }
   click('press','timer:start');
   front();timer();
   phase='read';
   continue;
  }
  if(phase==='read'){
   const reading=readClock(),offset=Math.round(s.offset),period=reading.elapsed/reading.cycles;
   const row={offset,period,cycles:reading.cycles,elapsed:reading.elapsed,step:s.action_index};
   rows.push(row);
   s.evidence.push({source:'photogate-and-engraved-offset',...row});
   if(rows.length===1){
    setStop(false);
    phase='measure';
    continue;
   }
   const answer=measurePair(calibrationReading(s),rows);
   phase='done';
   return {action:'answer',m:Number(answer.m.toFixed(5)),I:Number(answer.I.toFixed(8))};
  }
  return null;
 }}};
}
