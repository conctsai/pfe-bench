import {project} from '../shared/stage.js';
import {createAdjustablePendulumPolicy} from './adjustable-reference.js';
export function createPendulumPolicy(s,renderer,getView){
 if(s.winch)return createAdjustablePendulumPolicy(s,renderer,getView);
 let queue=null,phase='start',previous=0,count=0;const cycles=s.instrument.timer==='analog'?30:12;
 const click=(action,id)=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded '+id);return {action,...p};};
 function inspect(point,zoom){return {kind:'inspect',point,zoom};}
 return {next(){for(;;){
  if(!queue){const L=s.length;queue=[{kind:'pick',id:'bob'},{kind:'move',to:[0,0,1000-L]},{action:'release'},{action:'wait',seconds:.5},inspect([-85,153,1000-L],4),{action:'front'},inspect([-85,153,1000],3),{action:'front'},{kind:'pick',id:'bob'},{kind:'move',to:[L*Math.sin(.05),0,1000-L*Math.cos(.05)]},{action:'release'}];}
  if(queue.length){const q=queue[0];if(q.kind==='move'){const delta=q.to.map((v,i)=>v-s.position[i]),distance=Math.hypot(...delta);if(distance<.005){queue.shift();continue;}const factor=Math.min(1,240/distance);return {action:'move',right:delta[0]*factor,down:delta[1]*factor,lift:delta[2]*factor,frame:'world'};}queue.shift();if(q.action)return q;if(q.kind==='pick'||q.kind==='press')return click(q.kind,q.id);if(q.kind==='inspect'){const p=project(getView(),q.point);return {action:'look',horizontal:-getView().horizontal,vertical:-getView().vertical,zoom:q.zoom,focus_x:p.x,focus_y:p.y};}}
  if(phase==='answer'){const elapsed=s.instrument.timer==='analog'?Math.round(s.clock*5)/5:Math.floor((s.clock+1e-7)*100)/100,L=Math.round(s.length*2)/2000;phase='done';return {action:'answer',g:Number((4*Math.PI**2*L/(elapsed/cycles)**2).toFixed(4))};}
  if(phase==='done')return null;
  const crossed=previous>0&&s.position[0]<=0&&s.velocity[0]<0;previous=s.position[0];
  if(crossed){if(phase==='start'){phase='count';return click('press','timer:start');}if(++count===cycles){phase='answer';queue=[{kind:'press',id:'timer:start'},inspect([310,-61,412],4),{action:'front'}];continue;}}
  const x=s.position[0],v=s.velocity[0],near=x>0&&v<0?x/-v:Infinity;return {action:'wait',seconds:Math.min(.12,Math.max(.002,near*.8))};
 }}};
}
