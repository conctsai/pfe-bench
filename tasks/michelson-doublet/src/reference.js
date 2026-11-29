// Author reference: control projection/camera framing is state-assisted. The
// wavelength estimate uses only native encoder/drum and photometer readbacks.
import {project} from '../shared/stage.js';
import {positionReading,powerReading,estimateWavelength} from './physics.js';
export function createMichelsonPolicy(s,renderer,getView){
 let queue=[],started=false,phase='setup',samples=[],count=0,estimate=null;
 const click=(action,id,extra={})=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded control '+id);return {action,...p,...extra};};
 function inspect(point,zoom,horizontal=0,vertical=10){queue.push({action:'front'},{kind:'inspect',point,zoom:Math.min(zoom,10),horizontal,vertical});if(zoom>10)queue.push({action:'look',zoom:zoom/10});queue.push({action:'front'});}
 return {next(){for(;;){
  if(!started){started=true;if(!s.power)queue.push({kind:'press',id:'source:power'});for(const id of ['moving','fixed'])if(!s.arms[id].open)queue.push({kind:'press',id:id+':shutter'});inspect([600,-s.screenDistance-3,180],6,0,5);queue.push(...[-20,-20,-20,3].map(turns=>({kind:'turn',id:'drive:fine',turns})),{action:'wait',seconds:.4});inspect([870,-65,86],18,0,5);inspect([870,-51,115],9,0,5);queue.push({kind:'inspect',point:[620,-379.3,32],zoom:6,horizontal:0,vertical:8},{action:'wait',seconds:.4});}
  if(queue.length){const a=queue.shift();if(a.action)return a;if(a.kind==='turn')return click('turn',a.id,{turns:a.turns});if(a.kind==='press')return click('press',a.id);if(a.kind==='inspect'){const p=project(getView(),a.point);return {action:'look',horizontal:a.horizontal-getView().horizontal,vertical:a.vertical-getView().vertical,zoom:a.zoom/getView().zoom,focus_x:p.x,focus_y:p.y};}}
  if(phase==='setup'){phase='sampling';}
  if(phase==='sampling'){
   samples.push({position:positionReading(s),power:powerReading(s)});count++;
   if(count<101){queue.push({action:'front'},{kind:'turn',id:'drive:fine',turns:.01},{kind:'inspect',point:[620,-379.3,32],zoom:6,horizontal:0,vertical:8},{action:'wait',seconds:.4});continue;}
   estimate=estimateWavelength(samples);phase='answer';inspect([620,-379.3,32],6,0,8);inspect([870,-51,115],9,0,5);inspect([870,-65,86],18,0,5);inspect([600,-s.screenDistance-3,180],6,0,5);continue;
  }
  if(phase==='answer'){phase='done';return {action:'answer',lambda:Number(estimate.wavelengthNm.toFixed(3))};}
  return null;
 }},measurements:()=>({samples:structuredClone(samples),estimate})};
}
