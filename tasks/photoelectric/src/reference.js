// Author-only controller. Geometry assists visible targeting. All estimates use
// native voltage/current/wavelength observations, not h/phi or reverse parameters.
import {project} from '../shared/stage.js';
import {currentReading,voltageReading,fitLine,estimateCutoff,LINES,C,E_CHARGE} from './physics.js';
export function createPhotoelectricPolicy(s,renderer,getView){
 const analysis=s.referenceAnalysis={method:'author-native-readings',dark:[],lines:[]};
 let voltageZero=0;const volts=()=>voltageReading(s)-voltageZero;
 let queue=[],started=false,phase='dark-low',darkLow=null,darkSlope=0,index=0,baseline=null,search=null,first=null,last=null,points=[],samples=[],sampleIndex=0;
 const click=(action,id,extra={})=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded control '+id);return {action,...p,...extra};};
 const wait=()=>queue.push({action:'wait',seconds:2});
 function voltage(v){queue.push({kind:'voltage',value:Math.round(v*1e4)/1e4});wait();}
 function view(which){queue.push({action:'front'},{kind:'view',which});}
 function range(n){queue.push({kind:'range',value:n});}
 function lineStart(){view('filter');queue.push({kind:'filter',index});view('panel');range(1);voltage(-3.8);phase='trim';}
 function beginSearch(target){search={target,lo:-3.4,hi:0,iterations:0};const mid=(search.lo+search.hi)/2;voltage(mid);phase='search';}
 function nextSample(){const v=first+(last-first)*sampleIndex/6;voltage(v);}
 return {next(){for(;;){
  if(!started){started=true;queue.push({action:'front'},{action:'look',horizontal:-24,vertical:-11});for(const [id,v]of [['source:lateral',-s.source.y],['source:height',180-s.source.z],['source:yaw',-s.source.yaw/.2],['source:pitch',-s.source.pitch/.2],['aperture',(120-s.apertureAngle)/360]])if(Math.abs(v)>1e-12)queue.push({kind:'turn',id,turns:v});queue.push({action:'front'});if(!s.power)queue.push({kind:'press',id:'source:power'});if(!s.shutter)queue.push({kind:'press',id:'source:shutter'});if(!s.calibration)queue.push({kind:'press',id:'meter:cal'});view('panel');range(0);phase='voltage-zero';}
  if(queue.length){const a=queue.shift();if(a.action)return a;if(a.kind==='turn')return click('turn',a.id,{turns:a.turns});if(a.kind==='press')return click('press',a.id);if(a.kind==='voltage')return click('turn','supply:coarse',{turns:a.value-volts()});if(a.kind==='range')return click('turn','meter:range',{turns:(a.value-s.range)/5});if(a.kind==='trim')return click('turn','meter:zero',{turns:a.turns});if(a.kind==='filter'){const delta=((-a.index*72-s.filterAngle+540)%360)-180;return click('turn','filter',{turns:delta/360});}if(a.kind==='view'){const where=a.which==='panel'?[525,-301.3,65]:[465-3.4,13,180],p=project(getView(),where),horizontal=a.which==='panel'?0:-45,vertical=a.which==='panel'?5:10,zoom=a.which==='panel'?3:5;return {action:'look',horizontal:horizontal-getView().horizontal,vertical:vertical-getView().vertical,zoom:zoom/getView().zoom,focus_x:p.x,focus_y:p.y};}}
  const r=currentReading(s),p={voltage:volts(),current:r.value,overload:r.overload};
  if(phase==='voltage-zero'){voltageZero=voltageReading(s);analysis.voltageZero=voltageZero;queue.push({kind:'press',id:'meter:cal'});voltage(-4);phase='dark-low';continue;}
  if(phase==='dark-low'){darkLow=p;analysis.dark.push({...p});voltage(2);phase='dark-high';continue;}
  if(phase==='dark-high'){darkSlope=(p.current-darkLow.current)/(p.voltage-darkLow.voltage);analysis.dark.push({...p});analysis.darkSlope=darkSlope;queue.push({action:'front'},{kind:'press',id:'source:shutter'});lineStart();continue;}
  if(phase==='trim'){if(p.overload)throw Error('Background exceeds calibration range');queue.push({kind:'trim',turns:-p.current/.002});range(0);voltage(-3.8);phase='baseline';continue;}
  if(phase==='baseline'){baseline={slope:darkSlope,intercept:p.current-darkSlope*p.voltage};beginSearch(.002);continue;}
  if(phase==='search'){
   const J=p.overload?Infinity:p.current-baseline.slope*p.voltage-baseline.intercept;if(J>search.target)search.hi=p.voltage;else search.lo=p.voltage;const mid=Math.round((search.lo+search.hi)/2*1e4)/1e4;
   if(++search.iterations<12&&search.hi-search.lo>=.0008&&mid>search.lo&&mid<search.hi){voltage(mid);continue;}
   const v=(search.lo+search.hi)/2;if(search.target===.002){first=v;beginSearch(.006);continue;}last=v;samples=[];sampleIndex=0;nextSample();phase='samples';continue;
  }
  if(phase==='samples'){if(p.overload)throw Error('Near-threshold meter overload');samples.push(p);if(++sampleIndex<7){nextSample();continue;}const stop=estimateCutoff(samples,baseline);analysis.lines.push({wavelength:LINES[index],baseline:{...baseline},samples:samples.map(p=>({...p})),stoppingVoltage:stop});points.push({x:C/(LINES[index]*1e-9),y:stop});if(++index<3){lineStart();continue;}phase='answer';continue;}
  if(phase==='answer'){const fit=fitLine(points);analysis.fit={...fit};phase='done';return {action:'answer',h:Number((fit.slope*E_CHARGE).toPrecision(8)),phi:Number((-fit.intercept).toFixed(5))};}
  return null;
 }}};
}
