// Author-side reference: state-assisted visual targeting/readback, no direct
// access to unknown resistance or arm error. All changes use public actions.
import {project} from '../shared/stage.js';
import {resistance,DECADES} from './physics.js';
export function createBridgePolicy(s,renderer,getView){
 let initialized=false,queue=[],low=0,high=99999,trial=50000,stage='search',pass=0,values=[],iterations=0;
 const click=(action,id,extra={})=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded control '+id);return {action,...p,...extra};};
 function setR(units){const digits=DECADES.map((v,i)=>Math.floor(units/Math.round(v*10))%10);for(let i=0;i<5;i++)if(Math.abs(s.dials[i]-digits[i])>1e-8)queue.push({kind:'dial',i,value:digits[i]});queue.push({action:'wait',seconds:1.5});}
 function inspect(){queue.push({kind:'inspect',point:[310,90,96],zoom:3},{action:'front'},{kind:'inspect',point:[-205,20,82],zoom:1.7},{action:'front'});}
 return {next(){for(;;){
  if(!initialized){initialized=true;if(s.power)queue.push({kind:'press',id:'power'});queue.push({action:'wait',seconds:1.5},{kind:'zero'},{action:'wait',seconds:1.5},{kind:'inspect',point:[310,90,96],zoom:3},{action:'front'},{kind:'press',id:'power'});if(!s.protected)queue.push({kind:'press',id:'protect'});if(!s.key)queue.push({kind:'press',id:'key'});setR(trial);}
  if(queue.length){const item=queue.shift();if(item.action)return item;if(item.kind==='press')return click('press',item.id);if(item.kind==='zero')return click('turn','zero',{turns:-s.pointer/.2});if(item.kind==='dial')return click('turn','dial:'+item.i,{turns:(item.value-s.dials[item.i])/12});if(item.kind==='inspect'){const p=project(getView(),item.point);return {action:'look',horizontal:-getView().horizontal,vertical:80-getView().vertical,zoom:item.zoom,focus_x:p.x,focus_y:p.y};}}
  if(stage==='search'){
   if(++iterations>20)throw Error('Reference search did not converge');
   // Positive branch current means the standard resistance is too large.
   if(s.pointer>0)high=trial;else low=trial;
   if(high-low<=1){trial=Math.round((low+high)/2);setR(trial);stage='fine';continue;}
   trial=Math.floor((low+high)/2);setR(trial);continue;
  }
  if(stage==='fine'){if(s.protected)queue.push({kind:'press',id:'protect'});queue.push({action:'wait',seconds:1.5});inspect();stage='capture';continue;}
  if(stage==='capture'){
   values.push(resistance(s));if(pass===0){pass=1;queue.push({kind:'press',id:'protect'},{kind:'press',id:'swap'});low=0;high=99999;trial=50000;iterations=0;setR(trial);stage='search';continue;}
   stage='done';return {action:'answer',R:Number(Math.sqrt(values[0]*values[1]).toFixed(2))};
  }
  return null;
 }}};
}
