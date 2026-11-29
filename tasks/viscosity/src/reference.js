// Private author policy: geometry/velocity locate the ball and crossing events.
// The final viscosity uses certificate/ruler/stopwatch readings, never hidden eta.
import {project} from '../shared/stage.js';
import {TUBE,TIMER} from './geometry.js';
import {viscosityFromReadings} from './physics.js';
import {createContactPolicy} from './micrometer-reference.js';
export function createViscosityPolicy(s,renderer,getView,readClock){
 if(s.instrument.diameterMeasurement==='micrometer')return createContactPolicy(renderer.pilotObservation);
 let queue=null,phase='upper',done=false;const id='ball:3',b=s.balls[id];
 const inspect=(point,zoom,vertical=0)=>({kind:'inspect',point,zoom,vertical});
 const click=(action,id)=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded '+id);return {action,...p};};
 return {next(){for(;;){
  if(done)return null;
  if(queue===null)queue=[...(s.running?[{kind:'press',id:'timer:start'}]:[]),{kind:'press',id:'timer:reset'},inspect([-185,-29.1,136],4),{action:'front'},inspect([185,-100.1,150],4),{action:'front'},inspect([63,-31.1,505],4),{action:'front'},{kind:'marker',id:'lower',to:75},{kind:'marker',id:'upper',to:430},{kind:'marker',id:'lower',to:200},inspect([-100,-.1,430],6),{action:'front'},inspect([-100,-.1,200],6),{action:'front'},inspect(b.position,5,20),{kind:'pick',id},{action:'front'},{kind:'move',to:[null,null,580]},{kind:'move',to:[0,0,580]},{kind:'move',to:[0,0,525]},{action:'release'},{action:'front'},inspect([0,0,315],2)];
  if(queue.length){const q=queue[0];
   if(q.kind==='move'){const d=q.to.map((v,i)=>v===null?0:v-b.position[i]),distance=Math.hypot(...d);if(distance<.01){queue.shift();continue;}const f=Math.min(1,240/distance);return {action:'move',right:d[0]*f,down:d[1]*f,lift:d[2]*f,frame:'world'};}
   if(q.kind==='marker'){const d=q.to-s.markers[q.id];if(Math.abs(d)<.02){queue.shift();continue;}return {...click('turn','adjust:'+q.id),turns:Math.max(-20,Math.min(20,d/5))};}
   queue.shift();if(q.action)return q;if(q.kind==='pick'||q.kind==='press')return click(q.kind,q.id);
   if(q.kind==='inspect'){const p=project(getView(),q.point);return {action:'look',horizontal:-getView().horizontal,vertical:q.vertical-getView().vertical,zoom:q.zoom,focus_x:p.x,focus_y:p.y};}
  }
  if(phase==='answer'){done=true;const eta=viscosityFromReadings({diameter:Number((2*b.radius).toFixed(2)),ballDensity:b.density,fluidDensity:s.fluidDensity,distance:Math.round((s.markers.upper-TUBE.bottom)*2)/2-Math.round((s.markers.lower-TUBE.bottom)*2)/2,time:readClock(),tubeDiameter:64});return {action:'answer',eta:Number(eta.toFixed(4))};}
  const level=s.markers[phase];
  if(b.position[2]<=level+.015){if(phase==='upper'){phase='lower';return click('press','timer:start');}phase='answer';queue=[inspect([TIMER.x,-65.1,TIMER.z+12],3),{action:'front'}];return click('press','timer:start');}
  return {action:'wait',seconds:Math.min(2,Math.max(.001,(b.position[2]-level)/Math.max(1,-b.velocity[2])*.8))};
 }}};}
