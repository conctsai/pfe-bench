// Author-only geometric targeting. Calibration inputs are the rendered native
// thermometer and meter values; the unknown reservoir temperature is not read.
import {project} from '../shared/stage.js';
import {temperatureReading,calibratedTemperature} from './physics.js';
import {BATHS} from './geometry.js';
export function createThermocouplePolicy(s,renderer,getView,readMeter){
 const rows=[];let queue=null,unknown=null,done=false;
 const click=(action,id)=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded '+id);return {action,...p};};
 function transfer(id,bath){const b=BATHS.find(b=>b.id===bath);return [{action:'front'},{kind:'pick',id},{kind:'move',id,to:[null,null,150]},{kind:'move',id,to:[b.x,b.y,150]},{kind:'move',id,to:[b.x,b.y,55]},{action:'release'}];}
 const wait=t=>Array.from({length:t/2},()=>({action:'wait',seconds:2}));
 const inspect=(point,zoom,vertical=0)=>({kind:'inspect',point,zoom,vertical});
 return {next(){for(;;){
  if(done)return null;
  if(queue===null){queue=[];if(!s.power)queue.push({kind:'press',id:'power'});queue.push(...transfer('cold','ice'),...wait(12));
   for(const id of ['A','B','C','X']){const b=BATHS.find(b=>b.id===id);queue.push(...transfer('hot',id));if(id==='X')queue.push(inspect([b.x,b.y,92],3.7,55),{action:'front'});queue.push(...wait(s.instrument.probe==='bead'?24:32));if(id!=='X')queue.push(inspect([b.x,b.y-57.2,93],5,60),{action:'front'});queue.push(inspect([45,-178,98],3),{kind:'record',id},{action:'front'});}
  }
  if(!queue.length){done=true;const T=calibratedTemperature(rows,unknown);return {action:'answer',T:Number(T.toFixed(2))};}
  const q=queue[0];
  if(q.kind==='move'){const p=s.probes[q.id].pose,d=q.to.map((v,i)=>v===null?0:v-p[['x','y','z'][i]]),distance=Math.hypot(...d);if(distance<.01){queue.shift();continue;}const f=Math.min(1,240/distance);return {action:'move',right:d[0]*f,down:d[1]*f,lift:d[2]*f,frame:'world'};}
  queue.shift();if(q.action)return q;
  if(q.kind==='pick'||q.kind==='press')return click(q.kind,q.id);
  if(q.kind==='inspect'){const p=project(getView(),q.point);return {action:'look',horizontal:-getView().horizontal,vertical:q.vertical-getView().vertical,zoom:q.zoom,focus_x:p.x,focus_y:p.y};}
  if(q.kind==='record'){if(q.id==='X')unknown=readMeter();else rows.push({T:temperatureReading(s,q.id),V:readMeter()});}
 }}};
}
