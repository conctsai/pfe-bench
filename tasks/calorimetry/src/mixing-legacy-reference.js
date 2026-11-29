// Short bath-start witness. An explicit initial console view replaces the
// historical off-screen room/control acquisition. Redundant resets are removed
// to retain the legacy 188-action trace; thermal waits/readings are unchanged.
import {project} from '../shared/stage.js';
import {estimateSpecificHeat} from './physics.js';
import {HOT,CUP,PLAQUE} from './geometry.js';
export function createBathStartPolicy(s,renderer,getView,readDisplay) {
 const rows=[];let queue=null,done=false,inputs=null,certificate=null,hotNative=null,roomNative=null,resolution=null,controls=null;
 const summary={chapters:[{name:'mb-overview',caption:'Mixed initial state: The sample is placed on a heat bath support, with the calorimeter cup and the original instrument on the right side.',step:0,duration:4}],readings:[]};s.referenceSummary=summary;
 const note=(name,caption)=>summary.chapters.push({name,caption,step:s.action_index+1,duration:4});
 const click=(action,id,extra={})=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded '+id);return {action,...p,...extra};};
 const wait=t=>Array.from({length:t/2},()=>({action:'wait',seconds:2}));
 const inspect=(point,zoom,vertical=0,name=null,caption=null)=>({kind:'inspect',point,zoom,vertical,name,caption});
 const meter=()=>inspect([0,-158.1,50],4.0);
 const analog=s.instrument.thermometer==='analog';
 const readingView=()=>analog?inspect([CUP.x+46,CUP.y+1.6,99],12/1.35):meter();
 return {next(){for(;;){
  if(done)return null;
  if(queue===null){
   queue=[meter(),{kind:'room'},{action:'front'},inspect(PLAQUE.face,5,68,'mb-calibration','Mass of the sample, mass of water on the calibration plate, and heat capacity of the calorimeter cup.'),{kind:'certificate'},{action:'front'},...wait(180)];
   queue.push(analog?inspect([HOT.x+46,HOT.y+1.6,171],10):meter(),{kind:'hot reading'},...(analog?[{action:'front'}]:[]),readingView(),{kind:'initial'},{action:'front'},
    {kind:'pick',id:'specimen'},{kind:'move',to:[null,null,150]},{kind:'move',to:[null,-55,150]},{kind:'move',to:[CUP.x,-55,150]},{kind:'move',to:[CUP.x,CUP.y,150]},{action:'release'},inspect([CUP.x,CUP.y,70],4,65,'mb-contact','The same sample is placed on a calorimeter cup stand, without the stirring rod.'),{action:'front'},{kind:'stir'},
    {kind:'press',id:'resetClock'},{kind:'press',id:'clock'},readingView(),{kind:'record'});
   for(let i=0;i<70;i++){queue.push({action:'wait',seconds:2},{kind:'record'});if(i===24)queue.push({action:'front'},inspect([CUP.x,CUP.y,68],4,58,'mb-stirring','Sample in cup, support, and stirring rod.'),...(analog?[]:[{action:'front'}]),readingView());}
   queue.push({action:'front'},inspect([0,-158.1,50],4.2,0,'mb-final-readout','Record the final readings on the thermometer and digital stopwatch.'),{kind:'answer'});
  }
  const q=queue[0];if(!q){done=true;return null;}
  if(q.kind==='move'){const p=s.specimen.pose,d=q.to.map((v,i)=>v===null?0:v-p[['x','y','z'][i]]),distance=Math.hypot(...d);if(distance<.01){queue.shift();continue;}const f=Math.min(1,230/distance);return {action:'move',right:d[0]*f,down:d[1]*f,lift:d[2]*f,frame:'world'};}
  queue.shift();if(q.action)return q;if(['pick','press','turn'].includes(q.kind))return click(q.kind,q.id,q.kind==='turn'?{turns:q.turns}:{});
  if(q.kind==='inspect'){
   if(q.name)note(q.name,q.caption);
   const p=project(getView(),q.point);return {action:'look',horizontal:-getView().horizontal,vertical:q.vertical-getView().vertical,zoom:Math.min(10,1.35*q.zoom/getView().zoom),focus_x:p.x,focus_y:p.y};
  }
  if(q.kind==='room'){const r=readDisplay();roomNative=r.ambient;controls={rpm:r.rpm,motorOn:r.motorOn};}
  if(q.kind==='certificate'){const r=readDisplay();certificate={mass:r.mass,waterMass:r.waterMass,cupCapacity:r.cupCapacity};}
  if(q.kind==='hot reading'){const r=readDisplay();hotNative=r.hot;resolution=r.resolution;}
  if(q.kind==='initial'){inputs={...certificate,resolution,hot:hotNative,initial:readDisplay().T,ambient:roomNative};summary.readings.push({kind:'calibration',...inputs});}
  if(q.kind==='stir'){queue.unshift({kind:'turn',id:'speed',turns:(600-controls.rpm)/100},...(!controls.motorOn?[{kind:'press',id:'motor'}]:[]));}
  if(q.kind==='record'){const r=readDisplay();rows.push({t:s.instrument.thermometer==='analog'?2*rows.length:r.t,T:r.T});}
  if(q.kind==='answer'){
   done=true;if(Math.abs(readDisplay().t-rows.at(-1).t)>.011)throw Error('Public wait durations disagree with native stopwatch');const fit=estimateSpecificHeat(rows,inputs);
   summary.readings.push(...rows.map(r=>({kind:'time-series',...r})));summary.calculation={...fit,...inputs};note('mb-result','Final raw readings of thermometer and stopwatch.');return {action:'answer',c:Number(fit.c.toFixed(2))};
  }
 }}};
}
