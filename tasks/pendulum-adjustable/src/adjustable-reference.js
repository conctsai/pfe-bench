import {project} from '../shared/stage.js';
export function createAdjustablePendulumPolicy(s,renderer,getView){
 const targets=[410,600,790],cycles=s.instrument.timer==='analog'?40:10;
 let i=0,phase='clock-calibration',queue=[{action:'front'},{kind:'press',id:'timer:reset'},{kind:'press',id:'timer:start'},...Array.from({length:5},()=>({action:'wait',seconds:2})),{kind:'press',id:'timer:start'},{kind:'inspect',point:[310,-61,412],zoom:6}],previous=0,previousTime=0,seenSpeed=0,count=0,lastCross=null,firstCross=null,observedPeriod=null,elapsed=0;
 let clockGain=1;const readings=[];
 const click=(action,id,extra={})=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded '+id);return {action,...p,...extra};};
 function inspect(point,zoom=6){return {kind:'inspect',point,zoom};}
 function lengthReading(){return Math.round((1000-s.position[2])*2)/2000;}
 return {next(){for(;;){
  if(queue.length){const q=queue[0];if(q.kind==='move'){
   const target=q.target==='rest'?[0,0,1000-s.length]:[s.length*Math.sin(.03),0,1000-s.length*Math.cos(.03)],delta=target.map((v,j)=>v-s.position[j]),distance=Math.hypot(...delta);if(distance<.005){queue.shift();continue;}const scale=Math.min(1,240/distance);return {action:'move',right:delta[0]*scale,down:delta[1]*scale,lift:delta[2]*scale,frame:'world'};
  }queue.shift();if(q.action)return q;if(q.kind==='pick'||q.kind==='press')return click(q.kind,q.id);if(q.kind==='inspect'){const p=project(getView(),q.point);return {action:'look',horizontal:-getView().horizontal,vertical:-getView().vertical,zoom:q.zoom,focus_x:p.x,focus_y:p.y};}if(q.kind==='readLength'){readings.push({length:lengthReading()});continue;}}
  if(phase==='clock-calibration'){clockGain=(Math.floor((s.clock+1e-7)*100)/100)/10;s.referenceClockCalibration={indicated:s.clock,elapsed:10,gain:clockGain};phase='adjust';queue=[{action:'front'},{kind:'press',id:'timer:reset'}];continue;}
  if(phase==='adjust'){
   const error=s.length-targets[i],desired=Math.max(-.25,Math.min(.25,error/80));
   if(Math.abs(error)<.3&&Math.abs(s.winch.rate)<.5){phase='setup';queue=[{action:'wait',seconds:2},{kind:'pick',id:'bob'},{kind:'move',target:'rest'},{action:'release'},{action:'wait',seconds:.3},inspect([-85,152.95,1000-s.length]),{action:'front'},...(i===0?[inspect([-85,152.95,1000],5),{action:'front'}]:[]),{kind:'readLength'},{kind:'pick',id:'bob'},{kind:'move',target:'amplitude'},{action:'release'},{kind:'press',id:'timer:reset'}];if(Math.abs(s.winch.command)>.00001)return click('turn','winch:speed',{turns:-s.winch.command});continue;}
   if(Math.abs(desired-s.winch.command)>.002)return click('turn','winch:speed',{turns:desired-s.winch.command});
   return {action:'wait',seconds:Math.abs(error)>60?2:.5};
  }
  if(phase==='setup'){phase='start';previous=s.position[0];previousTime=s.time;seenSpeed=0;count=0;lastCross=null;firstCross=null;observedPeriod=null;}
  if(phase==='finish'){
   elapsed=s.instrument.timer==='analog'?Math.round(s.clock*5)/5:Math.floor((s.clock+1e-7)*100)/100;Object.assign(readings.at(-1),{elapsed,cycles,period:elapsed/(cycles*clockGain)});s.referenceMeasurements=structuredClone(readings);
   if(++i<targets.length){phase='adjust';queue=[{action:'front'}];continue;}
   const x=readings.map(r=>r.length),y=readings.map(r=>r.period**2),mx=x.reduce((a,b)=>a+b)/x.length,my=y.reduce((a,b)=>a+b)/y.length,slope=x.reduce((a,v,j)=>a+(v-mx)*(y[j]-my),0)/x.reduce((a,v)=>a+(v-mx)**2,0),g=4*Math.PI**2/slope;
   s.referenceFit={slope,intercept:my-slope*mx,g,method:'OLS T^2 versus native pivot-to-centre length'};phase='done';return {action:'answer',g:Number(g.toFixed(5))};
  }
  if(phase==='done')return null;
  const x=Math.round(s.position[0]*20)/20,dt=s.time-previousTime;
  if(dt>0)seenSpeed=(x-previous)/dt;
  const crossed=previous>0&&x<=0;
  // Interpolate the visible centre-line return within the observed bracket.
  // Predict from the estimated crossing itself, not the delayed sample time.
  const crossingTime=crossed&&dt>0?s.time-dt*x/(x-previous):s.time;
  previous=x;previousTime=s.time;
  if(crossed){
   if(phase==='start'){phase='count';lastCross=crossingTime;firstCross=crossingTime;return click('press','timer:start');}
   lastCross=crossingTime;observedPeriod=(crossingTime-firstCross)/(count+1);
   if(++count===cycles){phase='finish';queue=[{kind:'press',id:'timer:start'},inspect([310,-61,412],6)];continue;}
  }
  // Observe one point before and one after each predicted return. The period
  // estimate averages manually counted returns; it never reads hidden g.
  if(observedPeriod){const until=observedPeriod-.005-(s.time-lastCross);if(until>.002)return {action:'wait',seconds:Math.min(2,until)};return {action:'wait',seconds:.01};}
  const near=x>0&&seenSpeed<0?x/-seenSpeed:Infinity;
  return {action:'wait',seconds:Math.min(.16,Math.max(.0005,near*.85))};
 }}};
}
