// Author-side reference only. It never runs in the exported Agent workspace.
// Control-state targeting is author-side, but polarization metrology reads only
// the same finite-resolution, range-limited channel that illuminates the meter.
import {project} from '../shared/stage.js';
import {spotMetrics,mod180} from './physics.js';
import {opticalPlaneOffset} from './geometry.js';
import {METER,fitMalus,extinctionFromFit} from './polarization-meter.js';
function focusMinimum(s,a,b){
 const copy=structuredClone(s),score=x=>{copy.devices.lens.x=x;return spotMetrics(copy).rms;};
 const g=(Math.sqrt(5)-1)/2;let c=b-g*(b-a),d=a+g*(b-a);
 for(let i=0;i<40;i++){if(score(c)<score(d)){b=d;d=c;c=b-g*(b-a);}else{a=c;c=d;d=a+g*(b-a);}}
 return (a+b)/2;
}
export function createOpticsPolicy(s,renderer,getView){
 let queue=null,index=0,measurements=[],dark=null,angularDark=null;
 function build(){
  const q=[],turn=(id,value)=>q.push({kind:'turn',id,value}),move=(id,x)=>{q.push({kind:'pick',id},{kind:'move',id,x},{action:'release'});};
  for(const d of Object.values(s.devices)){
   if(d.lock>.01)turn(d.id+':lock',-d.lock);
   if(Math.abs(d.y)>.0001)turn(d.id+':lateral',-d.y);
   if(Math.abs(d.z-110)>.0001)turn(d.id+':height',(110-d.z)/(s.instrument.mount==='fine'?2:5));
  }
  if(s.task==='lens'){
   const aligned=structuredClone(s);for(const d of Object.values(aligned.devices)){d.y=0;d.z=110;}
   const left=aligned.devices.source.x+opticalPlaneOffset(s,'source'),right=aligned.devices.screen.x+opticalPlaneOffset(s,'screen'),middle=(left+right)/2;
   const x1=focusMinimum(aligned,left+75,middle-5),x2=focusMinimum(aligned,middle+5,right-75);
   for(const [j,x] of [x1,x2].entries()){
    for(const offset of [-18,-6,0,6,0])move('lens',x+offset);
    q.push({kind:'capture',index:j},{kind:'inspect',id:'screen'});
    q.push({action:'front'},{kind:'inspect-ruler',id:'lens'},{action:'front'});
   }
   for(const id of ['source','screen'])q.push({kind:'inspect-ruler',id},{action:'front'});
   q.push({kind:'answer-lens'});
  }else{
   // Put the native polarizer cursor on an integer-degree mark, not a hidden
   // transmission axis. Measure dark on each gain; keep the finest non-OL one.
   q.push({kind:'angle',id:'polarizer',value:0},{kind:'inspect-angle',id:'polarizer'},{action:'front'},{kind:'press',id:'source:power'});
   for(const range of [0,1,2])q.push({kind:'range',value:range},{kind:'inspect-meter'},{kind:'capture-dark'},{action:'front'});
   q.push({kind:'range',value:0},{kind:'press',id:'source:power'});
   for(let angle=0;angle<180;angle+=30){q.push({kind:'angle',value:angle},{kind:'inspect-angle',id:'analyzer'},{action:'front'},{kind:'press',id:'source:power'},{kind:'inspect-meter'},{kind:'capture-angular-dark'},{action:'front'},{kind:'press',id:'source:power'},{kind:'inspect-meter'},{kind:'capture-polar'},{action:'front'});}
   q.push({kind:'refine-polar'});
  }return q;
 }
 function click(action,id,extra={}){
  const p=renderer.controlPoint(id,getView());if(!p)throw Error('Reference control occluded: '+id);
  return {action,...p,...extra};
 }
 return {next(){
  queue??=build();for(;;){const item=queue[index];if(!item)return null;
   if(item.action){index++;return item;}
   if(item.kind==='turn'){index++;return click('turn',item.id,{turns:item.value});}
   if(item.kind==='pick'){index++;return click('pick',item.id);}
   if(item.kind==='press'){index++;return click('press',item.id);}
   if(item.kind==='move'){
    const remaining=item.x-s.devices[item.id].x,dx=Math.max(-240,Math.min(240,remaining));if(Math.abs(remaining)<1e-5){index++;continue;}
    return {action:'move',right:dx,down:0,lift:0,frame:'world'};
   }
   if(item.kind==='inspect'){
    const p=renderer.controlPoint(item.id,getView());index++;return {action:'look',horizontal:62,vertical:-15,zoom:2.4,...(p?{focus_x:p.x,focus_y:p.y}:{})};
   }
   if(item.kind==='inspect-angle'){const d=s.devices[item.id],p=project(getView(),[d.x,d.y,d.z]);index++;return {action:'look',horizontal:-78,vertical:-14,zoom:7,focus_x:p.x,focus_y:p.y};}
   if(item.kind==='inspect-ruler'){const p=project(getView(),[s.devices[item.id].x+opticalPlaneOffset(s,item.id),-47,26.6]);index++;return {action:'look',horizontal:-18,vertical:40,zoom:6,focus_x:p.x,focus_y:p.y};}
   if(item.kind==='inspect-meter'){
    const view=getView(),p=project(view,METER.face);index++;
    return {action:'look',horizontal:-view.horizontal,vertical:-view.vertical,zoom:6/view.zoom,focus_x:p.x,focus_y:p.y};
   }
   if(item.kind==='capture'){measurements[item.index]=s.devices.lens.x;index++;continue;}
   if(item.kind==='answer-lens'){
    const L=s.devices.screen.x+opticalPlaneOffset(s,'screen')-s.devices.source.x-opticalPlaneOffset(s,'source'),d=Math.abs(measurements[1]-measurements[0]);index++;return {action:'answer',f:Number(((L*L-d*d)/(4*L)).toFixed(2))};
   }
   if(item.kind==='angle'){
    const id=item.id??'analyzer';index++;return click('turn',id+':angle',{turns:(item.value-s.devices[id].angle)/360});
   }
   if(item.kind==='range'){
    if(renderer.detectorReading().range===item.value){index++;continue;}
    return click('press','meter:range');
   }
   if(item.kind==='capture-dark'){
    const reading=renderer.detectorReading();
    if(!reading.overrange&&(!dark||reading.quantum<dark.quantum))dark=reading;
    index++;continue;
   }
   if(item.kind==='capture-angular-dark'){angularDark=renderer.detectorReading();index++;continue;}
   if(item.kind==='capture-polar'){
    // All commanded cursors in this scan are on native one-degree marks.
    const angle=mod180(Math.round(s.devices.analyzer.angle)-Math.round(s.devices.polarizer.angle));
    const light=renderer.detectorReading();if(!light.overrange&&!angularDark.overrange)measurements.push({angle,...light,power:light.power-angularDark.power});index++;continue;
   }
   if(item.kind==='refine-polar'){
    // Coarse sweep locates the crossed orientation. The low-range sweep then
    // resolves leakage without estimating it by subtracting two bright powers.
    const crossed=Math.round(mod180(fitMalus(measurements).theta0+90)),fine=[{kind:'range',value:1}];
    for(let offset=-12;offset<=12;offset+=3)fine.push({kind:'angle',value:mod180(crossed+offset)},{kind:'inspect-angle',id:'analyzer'},{action:'front'},{kind:'press',id:'source:power'},{kind:'inspect-meter'},{kind:'capture-angular-dark'},{action:'front'},{kind:'press',id:'source:power'},{kind:'inspect-meter'},{kind:'capture-polar'},{action:'front'});
    fine.push({kind:'answer-polar'});queue.splice(index,1,...fine);continue;
   }
   if(item.kind==='answer-polar'){
    const fit=fitMalus(measurements),r=fit.maximum/fit.minimum;
    index++;return {action:'answer',theta0:Number(fit.theta0.toFixed(2))%180,r:Number(r.toFixed(3))};
   }
   throw Error('Unknown reference step');
  }
 }};
}
