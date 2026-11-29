// Private author reference. Placement uses state; the unknown aperture is never
// consulted. The result comes from meter minima and native position readbacks.
import {project} from '../shared/stage.js';
import {readMeter} from './physics.js';
export function createDiffractionPolicy(s,renderer,getView){
 let queue=[],started=false,stage='dark',x=0,best=null,bracket=null,probe=null,pair=[],right=null,left=null,iterations=0,dark=[],background=null;
 const click=(action,id,extra={})=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded control '+id);return {action,...p,...extra};};
 const raw=()=>{const m=readMeter(s);return m.overload?Infinity:s.instrument.detector==='digital'?m.display:Math.round(m.display/(m.range/200))*(m.range/200);};
 const read=()=>{const v=raw();return background&&v!==Infinity?v-(background[0]+background[1]*s.scan+background[2]*s.scan*s.scan):v;};
 function sampleAt(p){queue.push({kind:'scan',position:p},{action:'wait',seconds:1.5});}
 function inspect(point,zoom=3,horizontal=0,vertical=25){queue.push({action:'front'},{kind:'inspect',point,zoom:Math.min(10,zoom),horizontal,vertical});if(zoom>10)queue.push({action:'look',zoom:zoom/10});queue.push({action:'front'});}
 function startFine(lo,hi){bracket=[lo,hi];pair=[];probe=lo+(hi-lo)/3;sampleAt(probe);stage='fine';}
 return {next(){for(;;){
  if(!started){started=true;if(s.devices.source.x!==100||s.devices.slit.x!==320||s.devices.detector.x!==1060)for(const [id,position]of [['source',50],['detector',1150],['slit',320],['source',100],['detector',1060]])queue.push({kind:'slide',id,position});for(const d of Object.values(s.devices)){if(d.y)queue.push({kind:'turn',id:d.id+':lateral',turns:-d.y});if(d.z!==130)queue.push({kind:'turn',id:d.id+':height',turns:(130-d.z)/2});}queue.push({kind:'turn',id:'slit:angle',turns:-s.devices.slit.angle/360});if(!s.power)queue.push({kind:'press',id:'source:power'});queue.push({kind:'press',id:'source:power'});sampleAt(-10);}
  if(queue.length){const a=queue.shift();if(a.action)return a;if(a.kind==='turn')return click('turn',a.id,{turns:a.turns});if(a.kind==='press')return click('press',a.id);if(a.kind==='slide'){const d=s.devices[a.id],dx=a.position-d.x;if(Math.abs(dx)<.02){if(s.held)return {action:'release'};continue;}queue.unshift(a);if(d.lock>=.8)return click('turn',a.id+':lock',{turns:-d.lock});if(s.held!==a.id)return click('pick',a.id);return {action:'move',right:Math.max(-250,Math.min(250,dx)),down:0,lift:0,frame:'world'};}if(a.kind==='scan'){const t=(a.position-s.scan)/.5;if(Math.abs(t)>20){queue.unshift(a);return click('turn','detector:scan',{turns:Math.sign(t)*20});}return click('turn','detector:scan',{turns:t});}if(a.kind==='inspect'){const p=project(getView(),a.point);return {action:'look',horizontal:a.horizontal-getView().horizontal,vertical:a.vertical-getView().vertical,zoom:a.zoom,focus_x:p.x,focus_y:p.y};}}
  const value=read();
  // Select sensitivity from the visible meter indication, including overload.
  if(raw()===Infinity&&s.range<3)return click('turn','meter:range',{turns:1/6});
  if(s.range>0&&raw()<readMeter(s).range*.08)return click('turn','meter:range',{turns:-1/6});
  if(stage==='dark'){
   dark.push({x:s.scan,y:raw()});
   if(dark.length<3){sampleAt(dark.length===1?0:10);continue;}
   const [a,b,c]=dark;background=[b.y,(c.y-a.y)/20,(c.y+a.y-2*b.y)/200];
   s.referenceSummary={darkSamples:dark,background};
   queue.push({kind:'press',id:'source:power'});sampleAt(0);stage='coarse';continue;
  }
  if(stage==='coarse'){
   // Quantized readings can form a flat minimum over multiple coarse samples.
   // Bracket the full plateau before refining, rather than requiring one low point.
   if(!best||value<best.value)best={value,lo:x,hi:x};else if(value===best.value)best.hi=x;
   else if(best.lo>0&&x>=1){startFine(Math.max(0,best.lo-.5),best.hi+.5);continue;}
   x+=.5;if(x>18)throw Error('First diffraction minimum not bracketed');sampleAt(x);continue;
  }
  if(stage==='fine'){
   pair.push({x:probe,y:value});if(pair.length===1){probe=bracket[1]-(bracket[1]-bracket[0])/3;sampleAt(probe);continue;}
   if(pair[0].y<pair[1].y)bracket[1]=pair[1].x;else if(pair[0].y>pair[1].y)bracket[0]=pair[0].x;else bracket=[pair[0].x,pair[1].x];pair=[];
   if(bracket[1]-bracket[0]>.025&&++iterations<20){probe=bracket[0]+(bracket[1]-bracket[0])/3;sampleAt(probe);continue;}
   const minimum=Math.round((bracket[0]+bracket[1])/2*100)/100;sampleAt(minimum);const d=s.devices.detector;inspect([970,-228,40],4,0,10);inspect([d.x-8,minimum,d.z-15],10,-75,15);inspect([d.x+6,d.y-66,d.z-17],20,0,8);
   if(right===null){right=minimum;iterations=0;stage='left';continue;}left=minimum;stage='answer';continue;
  }
  if(stage==='left'){startFine(-right-.6,-right+.6);continue;}
  if(stage==='answer'){const L=Math.round(s.devices.detector.x)-Math.round(s.devices.slit.x);stage='done';return {action:'answer',a:Number((2*s.wavelengthNm*1e-6*L/(right-left)).toFixed(5))};}
  return null;
 }}};
}
