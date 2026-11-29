// Author-side targeting and native meter/coordinate readback, never PDE values.
import {project} from '../shared/stage.js';
import {G} from './geometry.js';
export function createFieldPolicy(s,renderer,getView,measurement){
 let started=false,queue=[],phase='sample',index=0;const h=15,points=[[h,0],[-h,0],[2*h,0],[-2*h,0],[0,h],[0,-h],[0,2*h],[0,-2*h]],readings=[];
 const click=(action,id,extra={})=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded control '+id);return {action,...p,...extra};};
 const press=id=>queue.push({kind:'press',id});
 function readMeter(){const m=measurement();if(!m.power||!m.valid||m.status!=='ok'||!Number.isFinite(m.display))throw Error('Reference requires a powered, in-range meter reading ('+m.status+')');return m;}
 function move(dx,dy,dz){while(Math.max(Math.abs(dx),Math.abs(dy),Math.abs(dz))>1e-8){const q=[dx,dy,dz].map(v=>Math.sign(v)*Math.min(250,Math.abs(v)));queue.push({action:'move',right:q[0],down:q[1],lift:q[2],frame:'world'});dx-=q[0];dy-=q[1];dz-=q[2];}}
 function sample(){const [dx,dy]=points[index],x=G.center[0]+s.point[0]+dx,y=s.point[1]+dy;move(0,0,70-s.pose.z);move(x-s.pose.x,y-s.pose.y,0);move(0,0,-100);queue.push({action:'wait',seconds:1.5},{kind:'inspect',point:[x,y,G.surface],zoom:index===0?8:5,horizontal:index===0?20:0,vertical:index===0?30:82},{action:'front'},{kind:'inspect',point:[205,-55,66.2],zoom:3.3},{action:'front'});phase='capture';}
 return {next(){for(;;){
  if(!started){started=true;if(s.held)queue.push({action:'release'});if(!s.meterPower)press('meter:power');if(!s.shorted)press('meter:short');queue.push({action:'wait',seconds:1.5},{kind:'zero'},{action:'wait',seconds:1.5},{kind:'inspect',point:[205,-55,66.2],zoom:3.3},{action:'front'});press('meter:short');if(!s.power)press('source:power');if(s.reverse)press('source:reverse');queue.push({kind:'voltage'},{kind:'inspect',point:[G.center[0],154,24.3],zoom:3},{action:'front'},{kind:'pick'},{kind:'lift'},{kind:'upright'});phase='sample';}
  if(queue.length){const q=queue.shift();if(q.action)return q;if(q.kind==='press')return click('press',q.id);if(q.kind==='pick')return click('pick','probe');if(q.kind==='zero')return click('turn','meter:zero',{turns:-readMeter().display/.1});if(q.kind==='voltage')return click('turn','source:voltage',{turns:(Math.round(s.targetVoltage*1000)/1000-Math.round(s.voltage*1000)/1000)/16});if(q.kind==='lift')return {action:'move',right:0,down:0,lift:220-s.pose.z,frame:'world'};if(q.kind==='upright')return {action:'rotate',pitch:-s.pose.pitch,yaw:-s.pose.yaw,roll:-s.pose.roll};if(q.kind==='inspect'){const p=project(getView(),q.point);return {action:'look',horizontal:(q.horizontal??0)-getView().horizontal,vertical:(q.vertical??82)-getView().vertical,zoom:q.zoom,focus_x:p.x,focus_y:p.y};}}
  if(phase==='sample'){sample();continue;}
  if(phase==='capture'){const m=readMeter();if(m.shorted||m.contact?.kind!=='sheet')throw Error('Reference probe did not contact the sheet with an unshorted input');readings.push({x:Math.round(m.contact.x),y:Math.round(m.contact.y),voltage:m.display,time:s.time});s.referenceReadings=structuredClone(readings);if(++index<points.length){sample();continue;}queue.push({action:'release'});phase='answer';continue;}
  if(phase==='answer'){const v=readings.map(r=>r.voltage),Ex=(8*(v[1]-v[0])-(v[3]-v[2]))/(12*h)*1000,Ey=(8*(v[5]-v[4])-(v[7]-v[6]))/(12*h)*1000;phase='done';return {action:'answer',Ex:Number(Ex.toFixed(3)),Ey:Number(Ey.toFixed(3))};}
  return null;
 }}};
}
