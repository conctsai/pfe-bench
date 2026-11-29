// Retained 188-action witness for a specimen already sitting in the hot bath.
// Arithmetic reads only native rounded instruments; pose is only for targeting.
import {project} from '../shared/stage.js';
import {estimateSpecificHeat} from './physics.js';
import {HOT,CUP,PLAQUE} from './geometry.js';
export function createBathStartPolicy(s,renderer,getView,readDisplay) {
 const rows=[];let queue=null,done=false,inputs=null,certificate=null,hotNative=null,roomNative=null;
 const summary={chapters:[{name:'mb-overview',caption:'混合法初态：试样在热浴支架上，量热杯与原生仪表在右侧。',step:0,duration:4}],readings:[]};s.referenceSummary=summary;
 const note=(name,caption)=>summary.chapters.push({name,caption,step:s.action_index+1,duration:4});
 const click=(action,id,extra={})=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded '+id);return {action,...p,...extra};};
 const wait=t=>Array.from({length:t/2},()=>({action:'wait',seconds:2})),inspect=(point,zoom,vertical=0)=>({kind:'inspect',point,zoom,vertical});
 const readingView=()=>s.instrument.thermometer==='digital'?inspect([0,-158.1,50],4.4):inspect([CUP.x+46,CUP.y+1.6,86],10);
 return {next(){for(;;){
  if(done)return null;
  if(queue===null){roomNative=readDisplay().ambient;queue=[{action:'front'},inspect(PLAQUE.face,5,68),{kind:'certificate'},{action:'front'},...wait(180)];
   queue.push(s.instrument.thermometer==='digital'?inspect([-90,-158.1,52],5):inspect([HOT.x+46,HOT.y+1.6,168],10),{kind:'hot reading'},{action:'front'},readingView(),{kind:'initial'},{action:'front'},
    {kind:'pick',id:'specimen'},{kind:'move',to:[null,null,150]},{kind:'move',to:[null,-55,150]},{kind:'move',to:[CUP.x,-55,150]},{kind:'move',to:[CUP.x,CUP.y,150]},{action:'release'},inspect([CUP.x,CUP.y,70],4,65),{action:'front'},
    {kind:'turn',id:'speed',turns:(600-readDisplay().rpm)/100});
   if(!readDisplay().motorOn)queue.push({kind:'press',id:'motor'});queue.push({kind:'press',id:'resetClock'},{kind:'press',id:'clock'},readingView(),{kind:'record'});
   for(let i=0;i<70;i++){queue.push({action:'wait',seconds:2},{kind:'record'});if(i===24)queue.push({action:'front'},inspect([CUP.x,CUP.y,68],4,58),{action:'front'},readingView());}
   queue.push({action:'front'},inspect([0,-158.1,50],4.2),{kind:'answer'});
  }
  const q=queue[0];if(!q){done=true;return null;}
  if(q.kind==='move'){const p=s.specimen.pose,d=q.to.map((v,i)=>v===null?0:v-p[['x','y','z'][i]]),distance=Math.hypot(...d);if(distance<.01){queue.shift();continue;}const f=Math.min(1,230/distance);return {action:'move',right:d[0]*f,down:d[1]*f,lift:d[2]*f,frame:'world'};}
  queue.shift();if(q.action)return q;if(['pick','press','turn'].includes(q.kind))return click(q.kind,q.id,q.kind==='turn'?{turns:q.turns}:{});
  if(q.kind==='inspect'){
   const names=[['mb-calibration','标定牌：试样质量、水质量与杯的已知热容。'],['mb-hot-reading','恒温热浴的原生温度读数。'],['mb-initial','量热杯初温的原生读数。'],['mb-contact','试样已落在量热杯的真实支架上，避开杯底搅拌棒。'],['mb-rise','量热杯温度随接触换热而上升。'],['mb-stirring','杯内试样、支架与转动搅拌棒的几何关系。'],['mb-cooling','量热杯的实际冷却读数；仍有室内散热。'],['mb-final-readout','数字秒表及原生仪表的最终读数。']];
   const entry=names[summary.chapters.length-1];if(entry)note(...entry);
   const p=project(getView(),q.point);return {action:'look',horizontal:-getView().horizontal,vertical:q.vertical-getView().vertical,zoom:q.zoom,focus_x:p.x,focus_y:p.y};
  }
  if(q.kind==='certificate'){const r=readDisplay();certificate={mass:r.mass,waterMass:r.waterMass,cupCapacity:r.cupCapacity,resolution:r.resolution};}
  if(q.kind==='hot reading')hotNative=readDisplay().hot;
  if(q.kind==='initial'){inputs={...certificate,hot:hotNative,initial:readDisplay().T,ambient:roomNative};summary.readings.push({kind:'calibration',...inputs});}
  if(q.kind==='record'){const r=readDisplay();rows.push({t:s.instrument.thermometer==='analog'?2*rows.length:r.t,T:r.T});}
  if(q.kind==='answer'){done=true;if(Math.abs(readDisplay().t-rows.at(-1).t)>.011)throw Error('Public wait durations disagree with native stopwatch');const fit=estimateSpecificHeat(rows,inputs);summary.readings.push(...rows.map(r=>({kind:'time-series',...r})));summary.calculation={...fit,...inputs};note('mb-result','由原生温度—时间数据、冷却修正与标定质量计算，c_X ≈ '+fit.c.toFixed(2)+' J/(kg K)。');return {action:'answer',c:Number(fit.c.toFixed(2))};}
 }}};
}
