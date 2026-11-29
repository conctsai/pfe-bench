import {project} from '../shared/stage.js';
import {currentReading,sampleCurrentReading,meterReading} from '../hall/physics.js';
import {SWITCH} from './geometry.js';
import {fitGradient,reversibleField} from './physics.js';

const HEIGHTS=[147,153.5,160,166.5,173];
const SETTLE=[{action:'wait',seconds:2},{action:'wait',seconds:1.2}];

export function createGradientPolicy(s,renderer,getView){
 let queue=[],phase='setup',index=0;
 const readings=[],rows=[];
 const front=()=>queue.push({action:'front'});
 const view=(point,zoom,vertical=0)=>queue.push({kind:'view',point,zoom,vertical});
 const action=(verb,id,extra={})=>queue.push({kind:'click',verb,id,...extra});
 const turn=(id,turns)=>action('turn',id,{turns});
 const press=id=>action('press',id);
 const meter=()=>view([260,-197.8,100],3.9);
 const stage=()=>view([0,-93.2,73],4);
 function record(kind){
  const row={source:kind,step:s.action_index,z:Number(s.z.toFixed(1)),V:meterReading(s),
   I:sampleCurrentReading(s),Im:currentReading(s),upperA:Number(s.gradient.upperActual.toFixed(3)),
   sign:(s.coilReverse?-1:1)*(s.sampleReverse?-1:1)};
  s.evidence.push(row);
  return row;
 }
 return {next(){for(;;){
  if(queue.length){
   const q=queue.shift();
   if(q.action)return q;
   if(q.kind==='view'){
    const v=getView(),p=project(v,q.point);
    return {action:'look',horizontal:-v.horizontal,vertical:q.vertical-v.vertical,
     zoom:q.zoom/v.zoom,focus_x:Math.max(.001,Math.min(.999,p.x)),focus_y:Math.max(.001,Math.min(.999,p.y))};
   }
   if(q.kind==='click'){
    const p=renderer.controlPoint(q.id,getView());
    if(!p)throw Error('Occluded Hall control '+q.id);
    return q.verb==='turn'?{action:q.verb,...p,turns:q.turns}:{action:q.verb,...p};
   }
   if(q.kind==='polarity'){
    if(s[q.id]!==q.value)queue.unshift({kind:'click',verb:'press',id:q.id});
    continue;
   }
   if(q.kind==='sample'){
    readings.push(record('native-hall-voltage'));continue;
   }
   if(q.kind==='selector-event'){record('selector-change');continue;}
  }
  if(phase==='setup'){
   front();view([-180,-155,.9],3.9,75);front();
   if(!s.power)press('power');
   queue.push(...SETTLE);
   phase='calibrate';continue;
  }
  if(phase==='calibrate'){
   turn('coil',(1.5-currentReading(s))/.5);
   turn('sample',(3-sampleCurrentReading(s))/2);
   if(s.selected!=='R')press('select');
   if(s.coilReverse)press('coilReverse');
   if(s.sampleReverse)press('sampleReverse');
   action('pick','carriage');
   queue.push({action:'move',right:20-s.x,down:0,lift:0,frame:'world'},{action:'release'});
   turn('lateral',-s.y/4);turn('height',(160-s.z)/4);turn('angle',-s.angle/30);
   front();view(SWITCH.knob,3.8);turn('winding',-.25);
   queue.push(...SETTLE);front();meter();
   phase='compare';continue;
  }
  if(phase==='compare'){
   record('same-winding');
   front();view(SWITCH.knob,3.8);turn('winding',.25);
   queue.push({kind:'selector-event'});front();meter();queue.push(...SETTLE);
   phase='initial-opposing';continue;
  }
  if(phase==='initial-opposing'){
   record('opposing-winding');
   front();turn('range',-.25);phase='scan';continue;
  }
  if(phase==='scan'){
   if(index===HEIGHTS.length){
    const result=fitGradient(rows);
    s.evidence.push({source:'axial-profile-fit',step:s.action_index,points:rows,...result});
    phase='done';
    return {action:'answer',G:Number(result.G.toFixed(5)),z0:Number(result.z0.toFixed(3))};
   }
   const height=HEIGHTS[index];
   front();turn('height',(height-s.z)/4);stage();
   for(const [I,B] of [[false,false],[true,false],[true,true],[false,true]]){
    front();queue.push({kind:'polarity',id:'sampleReverse',value:I},{kind:'polarity',id:'coilReverse',value:B});
    queue.push(...SETTLE);meter();queue.push({kind:'sample'});
   }
   phase='fit-row';continue;
  }
  if(phase==='fit-row'){
   const calibration=Number(s.referenceK.toFixed(1));
   const row={z:readings[0].z,B:reversibleField(readings,calibration),step:s.action_index};
   rows.push(row);s.evidence.push({source:'reversal-field-point',...row});
   readings.length=0;index++;phase='scan';continue;
  }
  return null;
 }}};
}
