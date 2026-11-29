// Author targeting and native readback; E never enters action or answer construction.
import {project} from '../shared/stage.js';
import {createDiameterPolicy} from './diameter-reference.js';
import {reflectedRay,focus,ocularPosition,emitGeometry,regressModulus} from './physics.js';
export function createYoungPolicy(s,renderer,getView,read){
 const diameterPolicy=s.micrometer?createDiameterPolicy(s,renderer,getView):null,endpointReference=!!s.micrometer;let diameterDone=!diameterPolicy;
 let started=false,phase='setup',queue=[],index=0,removing=false,rows=[],mass=0;
 const click=(action,id,extra={})=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded control '+id);return {action,...p,...extra};};
 function move(dx,dy,dz){while(Math.max(Math.abs(dx),Math.abs(dy),Math.abs(dz))>1e-8){const d=[dx,dy,dz].map(v=>Math.sign(v)*Math.min(250,Math.abs(v)));queue.push({action:'move',right:d[0],down:d[1],lift:d[2],frame:'world'});dx-=d[0];dy-=d[1];dz-=d[2];}}
 // Legacy certificate reference retains all nine readings. At nominal c=80
 // kg/s, t>=0.2*(1+added kg) gives exp(-8) free-response attenuation; the
 // 0.6 s floor covers lighter loads. The assigned micrometer keeps 1.5 s.
 function manipulate(i,load,settle=true){const w=s.weights[i],p=w.p,L=s.layout;if(!load)queue.push({action:'front'},{action:'look',horizontal:73,vertical:-24,zoom:2},{kind:'inspect',p:[...p],h:45,v:20,z:3/.84});queue.push({kind:'pick',id:w.id});move(0,0,215-p[2]);if(load){move(L.wx-p[0],310-p[1],0);move(0,L.wy-310,0);}else{move(0,310-p[1],0);move(215+i*90-p[0],160-310,0);}move(0,0,-215);queue.push({action:'release'});if(settle){const labelledMassAfter=mass+(load?1:-1)*Number(w.mass.toFixed(3));queue.push({action:'wait',seconds:s.micrometer?1.5:Math.max(.6,.2*(1+labelledMassAfter))});}queue.push({action:'front'});}
 function inspectReading(){if(phase==='load'&&index===1)queue.push({kind:'inspect',p:[s.layout.mx,s.layout.py+25,s.layout.pz+25],h:90,v:18,z:10},{action:'look',zoom:5/.42/10},{action:'front'});queue.push({kind:'readview'},{kind:'capture'},{action:'front'});}
 return {next(){if(!diameterDone){const action=diameterPolicy.next();if(action)return action;diameterDone=true;}for(;;){
  if(!started){
   started=true;if(s.held)queue.push({action:'release'});
   queue.push({action:'front'},{kind:'inspect',p:[-75,170,6],h:0,v:80,z:3/.42,name:'certificate'},{action:'front'});
   // The assigned in-situ laser case already has a visible spot. A slope does
   // not require resetting its private alignment angles to numerical zero.
   if(!s.micrometer||s.instrument.readout==='telescope'){
    queue.push({kind:'inspect',p:[s.layout.mx+35,s.layout.py,s.layout.pz+38],h:90,v:25,z:4},{kind:'turn',id:'mirror:tilt',value:-s.mirrorPitch/.05},{action:'front'},{kind:'inspect',p:[s.layout.mx-70,s.layout.ry-100,s.layout.mz],h:0,v:70,z:3});
    if(!s.power)queue.push({kind:'press',id:'power'});
    queue.push({kind:'turn',id:'aim:pitch',value:-s.aimPitch/.1},{kind:'turn',id:'aim:yaw',value:-s.aimYaw/.1});if(s.instrument.readout==='telescope')queue.push({kind:'focus'});
   }else if(!s.power)queue.push({kind:'inspect',p:[s.layout.mx-70,s.layout.ry-100,s.layout.mz],h:0,v:70,z:3},{kind:'press',id:'power'});
   queue.push({action:'front'},{action:'wait',seconds:1.5});phase='normalize';
  }
  if(queue.length){const q=queue.shift();if(q.action)return q;if(q.kind==='press'||q.kind==='pick')return click(q.kind,q.id);if(q.kind==='turn')return click('turn',q.id,{turns:q.value});if(q.kind==='focus'){const f=focus(s);queue.unshift({kind:'turn',id:'ocular',value:(25-s.ocularDistance)/.5},{kind:'turn',id:'objective',value:f.ideal-s.imageDistance});continue;}
   if(q.kind==='inspect'){if(q.name==='certificate'&&s.referenceSummary)s.referenceSummary.chapters.push({name:'certificate',caption:'SPECIMEN X: calibrated L, b, D and g',step:s.action_index+1,duration:3.4});const p=project(getView(),q.p);return {action:'look',horizontal:((q.h-getView().horizontal+540)%360)-180,vertical:q.v-getView().vertical,zoom:q.z,focus_x:p.x,focus_y:p.y};}
   if(q.kind==='readview'){const telescope=s.instrument.readout==='telescope',r=reflectedRay(s);if(!r?.valid)throw Error('Reference image misses ruler');const e=emitGeometry(s),p=telescope?ocularPosition(s):[r.screen[0]-20,r.screen[1],r.screen[2]],h=telescope?-Math.atan2(e.direction[0],e.direction[1])*180/Math.PI:180,v=telescope?-Math.asin(e.direction[2])*180/Math.PI:0;queue.unshift({kind:'inspect',p,h,v,z:10},{action:'look',zoom:telescope?26/.42/10:19/.42/10});continue;}
   if(q.kind==='capture'){const r=read();if(!r)throw Error('No optical reading');rows.push({mass,time:s.time,reading:r.value});s.referenceReadings=structuredClone(rows);if(s.referenceSummary){s.referenceSummary.readings.push({instrument:s.instrument.readout,...rows.at(-1),step:s.action_index});s.referenceSummary.chapters.push({name:'optical-'+rows.length,caption:(s.instrument.readout==='laser'?'Laser ruler':'Telescope eyepiece')+': '+r.value.toFixed(2)+' mm, added load '+mass.toFixed(3)+' kg',step:s.action_index,duration:3.4});}continue;}
  }
  if(phase==='normalize'){const already=s.weights.map((w,i)=>({w,i})).filter(({w})=>Math.hypot(w.p[0]-s.layout.wx,w.p[1]-s.layout.wy)<100).sort((a,b)=>b.w.p[2]-a.w.p[2])[0]?.i??-1;if(already>=0){manipulate(already,false);continue;}inspectReading();phase='load';continue;}
  // A legal low/high/low triplet identifies slope plus a linear time drift.
  // Intermediate disc placements still use full collision-limited actions;
  // only unneeded intermediate optical reads/waits are omitted in the micrometer branch.
  if(phase==='load'){if(index<4){const endpoint=!endpointReference||index===3;manipulate(index,true,endpoint);mass+=Number(s.weights[index].mass.toFixed(3));index++;if(endpoint)inspectReading();continue;}index=3;phase='unload';}
  if(phase==='unload'){if(index>=0){const endpoint=!endpointReference||index===0;manipulate(index,false,endpoint);mass-=Number(s.weights[index].mass.toFixed(3));index--;if(endpoint)inspectReading();continue;}phase='answer';}
  if(phase==='answer'){const calibrated={g:s.g,length:Number(s.length.toFixed(1)),diameter:s.micrometer?s.referenceMicrometer.diameter:Number(s.diameter.toFixed(3)),arm:Number(s.arm.toFixed(2)),distance:Number(s.distance.toFixed(1))},r=regressModulus(calibrated,rows);s.referenceFit=r;phase='done';return {action:'answer',E:Number(r.E.toPrecision(7))};}return null;
 }}};
}
