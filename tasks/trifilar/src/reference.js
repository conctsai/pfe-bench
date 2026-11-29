// Private author controller: targets actual visible meshes, counts state-assisted
// zero crossings, and computes I only from native mass, ruler and clock readings.
import {project} from '../shared/stage.js';
import {geometry,fromPeriods} from './physics.js';
export function createTrifilarPolicy(s,renderer,getView,readClock){
 let queue=null,phase='empty',count=0,previous=0,started=false,lastCross=0,period=0,longWait=false,T0=0,T1=0,done=false;const N=s.instrument.timer==='analog'?30:12;
 const click=(action,id)=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded '+id);return {action,...p};};
 const inspect=(point,zoom,vertical=0,horizontal=0)=>({kind:'inspect',point,zoom,vertical,horizontal});
 const press=id=>({kind:'press',id}),pick=id=>({kind:'pick',id});
 function resetCount(){count=0;previous=0;started=false;period=0;lastCross=0;longWait=false;}
 function countSetup(){return [{action:'front'},pick('platform'),{kind:'zero'},{action:'rotate',pitch:0,yaw:0,roll:5},{action:'release'},press('timer:reset'),inspect([0,0,geometry(s).z+10],2,42,15)];}
 return {next(){for(;;){
  if(done)return null;
  if(queue===null)queue=[...(s.running?[press('timer:start')]:[]),press('timer:reset'),pick('platform'),{kind:'zero'},{action:'release'},inspect([-320,32.7,175],4),{action:'front'},inspect([s.upperRadius,-8,914],10,75),{action:'front'},inspect([s.lowerRadius,-9,geometry(s).z+4],8,65),{action:'front'},inspect([-180,-102.1,900],6),{action:'front'},inspect([-180,-102.1,900-s.height],6),...countSetup()];
  if(queue.length){const q=queue[0];if(q.kind==='move'){const d=q.to.map((v,i)=>v===null?0:v-s.sample.position[i]),l=Math.hypot(...d);if(l<.008){queue.shift();continue;}const f=Math.min(1,230/l);return {action:'move',right:d[0]*f,down:d[1]*f,lift:d[2]*f,frame:'world'};}if(q.kind==='lower'){queue.shift();return {action:'move',right:0,down:0,lift:-40,frame:'world'};}if(q.kind==='clamp'){queue.shift();return {...click('turn','clamp:'+q.id),turns:q.close?20:(s.clamps[q.id]-45)/2};}queue.shift();if(q.action)return q;if(q.kind==='zero')return {action:'rotate',pitch:0,yaw:0,roll:-s.theta*180/Math.PI};if(q.kind==='press'||q.kind==='pick')return click(q.kind,q.id);if(q.kind==='inspect'){const p=project(getView(),q.point);return {action:'look',horizontal:q.horizontal-getView().horizontal,vertical:q.vertical-getView().vertical,zoom:q.zoom,focus_x:p.x,focus_y:p.y};}}
  if(phase==='load'){
   phase='loaded';resetCount();const z=geometry(s).z;queue=[{action:'front'},pick('platform'),{kind:'zero'},{action:'release'},{kind:'clamp',id:'front'},{kind:'clamp',id:'back'},inspect(s.sample.position,3,45),pick('sample'),{action:'front'},{kind:'move',to:[null,null,z+34]},{kind:'move',to:[null,0,null]},{kind:'move',to:[0,0,null]},{kind:'lower'},{action:'release'},{action:'wait',seconds:.02},{kind:'clamp',id:'front',close:true},{kind:'clamp',id:'back',close:true},inspect([0,0,z+24],4,55),...countSetup()];continue;
  }
  if(phase==='answer'){done=true;const I=fromPeriods({R:Math.round(s.upperRadius*2)/2000,r:Math.round(s.lowerRadius*2)/2000,H:Math.round(s.height*2)/2000,m0:Number(s.platformMass.toFixed(3)),m:Number(s.sampleMass.toFixed(3)),T0,T1});return {action:'answer',I:Number(I.toFixed(7))};}
  const crossed=previous>0&&s.theta<=0&&s.omega<0;previous=s.theta;
  if(crossed){if(!started){started=true;lastCross=s.time;return click('press','timer:start');}period=s.time-lastCross;lastCross=s.time;count++;if(count===N){const elapsed=readClock();if(phase==='empty'){T0=elapsed/N;phase='load';}else{T1=elapsed/N;phase='answer';}queue=[press('timer:start'),{action:'front'},inspect([315,-65,432],5),{action:'front'}];continue;}longWait=period>0;}
  if(longWait){longWait=false;return {action:'wait',seconds:Math.min(2,period*.965)};}
  const near=s.theta>0&&s.omega<0?s.theta/-s.omega:Infinity;return {action:'wait',seconds:Math.min(.16,Math.max(.001,near*.8))};
 }}};
}
