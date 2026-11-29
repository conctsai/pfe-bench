import {nearest,referenceTools} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {calibrationView,meterView,sampleView} from './render.js';

function crossing(rows,key,threshold) {
 for(let i=1;i<rows.length;i++){
  const previous=rows[i-1],current=rows[i];
  if(previous[key]>=threshold&&current[key]<=threshold&&current[key]<previous[key]){
   return previous.t+(current.t-previous.t)*(previous[key]-threshold)/(previous[key]-current[key]);
  }
 }
 return null;
}

export function createPolicy(state,renderer,view) {
 const {camera,summary,note,front,wait}=referenceTools(state,renderer,view);
 const photo=pose=>camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 function* actions() {
  note('overview','在相同的散热条件下比较标准件与未知金属的降温速度',false);
  note('samples','查看两个试样、温度探头和散热装置');
  yield photo(sampleView(state));
  yield front();
  note('calibration','读取试样质量和标准件的比热容');
  yield photo(calibrationView(state));
  yield front();
  if(state.heater)yield camera.hit('heater','press');
  const meter=meterView(state);
  note('initial','停止供热后记录两支温度计的初始示值');
  yield photo(meter);
  const record=()=>summary.readings.push({t:nearest(state.t,.1),ref:nearest(state.refC,.01),sample:nearest(state.sampleC,.01)});
  record();
  const minStart=Math.min(state.refC,state.sampleC);
  const high=Math.floor(minStart-3);
  const low=Math.floor(state.ambientC+(minStart-state.ambientC)*.65);
  for(let i=0;Math.max(state.refC,state.sampleC)>low&&i<100;i++){
   if(i===0)note('cooling','保持散热条件一致，推进仿真时间并记录两条冷却曲线');
   yield wait(10);
   record();
  }
  const interval=key=>{
   const a=crossing(summary.readings,key,high),b=crossing(summary.readings,key,low);
   if(a===null||b===null)throw Error('Cooling curve did not span the selected interval');
   return b-a;
  };
  const refSeconds=interval('ref'),sampleSeconds=interval('sample');
  const c=G.referenceHeat*state.refMassG/state.sampleMassG*sampleSeconds/refSeconds;
  note('compare','比较两个试样分别从 '+high+' °C 降到 '+low+' °C 所用的时间');
  yield wait(0);
  note('result','根据冷却时间和质量比，测得未知试样比热容 '+c.toFixed(1)+' J/(kg·K)',true,5.5);
  yield {action:'answer',c};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
