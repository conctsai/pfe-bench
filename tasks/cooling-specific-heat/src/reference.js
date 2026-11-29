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
  note('overview','Comparing the cooling rates of standard materials and unknown metals under the same heat dissipation conditions',false);
  note('samples','Inspect the two specimens, temperature probes, and cooling apparatus.');
  yield photo(sampleView(state));
  yield front();
  note('calibration','Read the specimen masses and the specific heat capacity of the reference material.');
  yield photo(calibrationView(state));
  yield front();
  if(state.heater)yield camera.hit('heater','press');
  const meter=meterView(state);
  note('initial','Record the initial readings of two thermometers after the heating is stopped.');
  yield photo(meter);
  const record=()=>summary.readings.push({t:nearest(state.t,.1),ref:nearest(state.refC,.01),sample:nearest(state.sampleC,.01)});
  record();
  const minStart=Math.min(state.refC,state.sampleC);
  const high=Math.floor(minStart-3);
  const low=Math.floor(state.ambientC+(minStart-state.ambientC)*.65);
  for(let i=0;Math.max(state.refC,state.sampleC)>low&&i<100;i++){
   if(i===0)note('cooling','Maintain consistent heat dissipation conditions, prolong the simulation time, and record two cooling curves.');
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
  note('compare','Compare the times required for the two specimens to cool from '+high+' °C to '+low+' °C.');
  yield wait(0);
  note('result','The cooling times and mass ratio give the unknown specimen a specific heat capacity of '+c.toFixed(1)+' J/(kg·K)',true,5.5);
  yield {action:'answer',c};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
