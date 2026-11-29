import {project} from '../shared/stage.js';
export function createAdjustablePendulumPolicy(s,renderer,getView){
 const targets=[410,600,790],cycles=s.instrument.timer==='analog'?80:20;
 let i=0,phase='adjust',queue=[{action:'front'},{kind:'inspect',point:[15,-10,1060],zoom:5},{action:'front'},{kind:'inspect',point:[-130,-25,943],zoom:5},{action:'front'}],previous=0,count=0,lastCross=null,observedPeriod=null,elapsed=0;
 const readings=[];
 const click=(action,id,extra={})=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded '+id);return {action,...p,...extra};};
 function inspect(point,zoom=6){return {kind:'inspect',point,zoom};}
 function lengthReading(){return Math.round((1000-s.position[2])*2)/2000;}
 return {next(){for(;;){
  if(queue.length){const q=queue[0];if(q.kind==='move'){
   const target=q.target==='rest'?[0,0,1000-s.length]:[s.length*Math.sin(.03),0,1000-s.length*Math.cos(.03)],delta=target.map((v,j)=>v-s.position[j]),distance=Math.hypot(...delta);if(distance<.005){queue.shift();continue;}const scale=Math.min(1,240/distance);return {action:'move',right:delta[0]*scale,down:delta[1]*scale,lift:delta[2]*scale,frame:'world'};
  }queue.shift();if(q.action)return q;if(q.kind==='pick'||q.kind==='press')return click(q.kind,q.id);if(q.kind==='inspect'){const p=project(getView(),q.point);return {action:'look',horizontal:-getView().horizontal,vertical:-getView().vertical,zoom:q.zoom,focus_x:p.x,focus_y:p.y};}if(q.kind==='readLength'){readings.push({length:lengthReading()});continue;}}
  if(phase==='adjust'){
   const error=s.length-targets[i],desired=Math.max(-.25,Math.min(.25,error/80));
   if(Math.abs(error)<.3&&Math.abs(s.winch.rate)<.5){phase='setup';queue=[{action:'wait',seconds:2},{kind:'pick',id:'bob'},{kind:'move',target:'rest'},{action:'release'},{action:'wait',seconds:.3},inspect([-85,152.95,1000-s.length]),{action:'front'},inspect([-85,152.95,1000],5),{action:'front'},{kind:'readLength'},{kind:'pick',id:'bob'},{kind:'move',target:'amplitude'},{action:'release'},{kind:'press',id:'timer:reset'}];if(Math.abs(s.winch.command)>.00001)return click('turn','winch:speed',{turns:-s.winch.command});continue;}
   if(Math.abs(desired-s.winch.command)>.002)return click('turn','winch:speed',{turns:desired-s.winch.command});
   return {action:'wait',seconds:.5};
  }
  if(phase==='setup'){phase='start';previous=s.position[0];count=0;lastCross=null;observedPeriod=null;}
  if(phase==='finish'){
   elapsed=s.instrument.timer==='analog'?Math.round(s.clock*5)/5:Math.floor((s.clock+1e-7)*100)/100;Object.assign(readings.at(-1),{elapsed,cycles,period:elapsed/cycles});s.referenceMeasurements=structuredClone(readings);
   if(++i<targets.length){phase='adjust';queue=[{action:'front'}];continue;}
   const x=readings.map(r=>r.length),y=readings.map(r=>r.period**2),mx=x.reduce((a,b)=>a+b)/x.length,my=y.reduce((a,b)=>a+b)/y.length,slope=x.reduce((a,v,j)=>a+(v-mx)*(y[j]-my),0)/x.reduce((a,v)=>a+(v-mx)**2,0),g=4*Math.PI**2/slope;
   s.referenceFit={slope,intercept:my-slope*mx,g,method:'OLS T^2 versus native pivot-to-centre length'};phase='done';return {action:'answer',g:Number(g.toFixed(5))};
  }
  if(phase==='done')return null;
  const crossed=previous>0&&s.position[0]<=0&&s.velocity[0]<0;previous=s.position[0];
  if(crossed){
   if(phase==='start'){phase='count';lastCross=s.time;return click('press','timer:start');}
   observedPeriod=s.time-lastCross;lastCross=s.time;
   if(++count===cycles){phase='finish';queue=[{kind:'press',id:'timer:start'},inspect([310,-61,412],6),{action:'front'}];continue;}
  }
  if(observedPeriod){const until=.96*observedPeriod-(s.time-lastCross);if(until>.04)return {action:'wait',seconds:Math.min(2,until)};}
  const x=s.position[0],v=s.velocity[0],near=x>0&&v<0?x/-v:Infinity;
  return {action:'wait',seconds:Math.min(.16,Math.max(.0005,near*.85))};
 }}};
}
