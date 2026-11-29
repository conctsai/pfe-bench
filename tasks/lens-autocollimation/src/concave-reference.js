import {project,FRONT} from '../shared/stage.js';
import {opticalPlaneOffset,opticalHead} from './geometry.js';
import {negativeFocalLength,focusFromImages} from './negative-focal.js';

export function createConcavePolicy(s,renderer,getView){
 const queue=[],readings={};
 const cursor=id=>Math.round((s.devices[id].x+opticalPlaneOffset(s,id))*10)/10;
 const move=(id,x)=>queue.push({kind:'move',id,x});
 const inspect=id=>queue.push({kind:'inspect',id},{action:'front'});
 const scan=(id,min,max,step)=>queue.push({kind:'scan',id,min,max,step,next:min,samples:[],awaiting:false});
 for(const d of Object.values(s.devices)){
  for(const [control,turns]of [['lock',-d.lock],['lateral',-d.y],['height',(110-d.z)/(s.instrument.mount==='fine'?2:5)]])
   if(Math.abs(turns)>1e-8)queue.push({kind:'turn',id:d.id+':'+control,turns});
 }
 queue.push({kind:'turn',id:'concave:withdraw',turns:12},{kind:'turn',id:'intermediate:withdraw',turns:-12});
 scan('intermediate',580,680,10);
 queue.push({kind:'first-reading'});
 let done=false;
 function click(action,id,extra={}){
  const point=renderer.controlPoint(id,getView());
  if(!point)throw Error('Occluded reference control '+id);
  return {action,...point,...extra};
 }
 function drive(row,id,x){
  if(s.held!==id)return click('pick',id);
  const position=s.devices[id].x,remaining=x-position;
  if(Math.abs(remaining)<.005)return null;
  if(row.attempted===x&&Math.abs(row.lastPosition-position)<1e-6)throw Error('Carrier stopped before requested position: '+id);
  row.attempted=x;row.lastPosition=position;
  return {action:'move',right:Math.max(-240,Math.min(240,remaining)),down:0,lift:0,frame:'world'};
 }
 return {next(){for(;;){
  if(done)return null;
  const row=queue[0];
  if(!row){done=true;return {action:'answer',f:Number(negativeFocalLength(readings.I,readings.x,readings.J).toFixed(2))};}
  if(row.action){queue.shift();return row;}
  if(row.kind==='turn'){queue.shift();return click('turn',row.id,{turns:row.turns});}
  if(row.kind==='move'){
   const action=drive(row,row.id,row.x);
   if(action)return action;
   queue.shift();return {action:'release'};
  }
  if(row.kind==='scan'){
   if(row.awaiting){
    const reading=renderer.screenReading(row.id);
    if(reading)row.samples.push({position:cursor(row.id),secondMoment:reading.secondMoment,flux:reading.flux});
    row.next+=row.step;row.awaiting=false;
   }
   if(row.next<=row.max+.001){
    const action=drive(row,row.id,row.next-opticalPlaneOffset(s,row.id));
    if(action)return action;
    row.awaiting=true;continue;
   }
   const position=focusFromImages(row.samples);
   readings[row.id+'Scan']=row.samples;
   queue.shift();
   queue.unshift({kind:'move',id:row.id,x:position-opticalPlaneOffset(s,row.id)},{kind:'inspect',id:row.id},{action:'front'});
   continue;
  }
  if(row.kind==='first-reading'){
   readings.I=cursor('intermediate');queue.shift();
   move('concave',readings.I-95);
   queue.push({kind:'turn',id:'intermediate:withdraw',turns:12},{kind:'turn',id:'concave:withdraw',turns:-12});
   // Both screen carriers remain on the same rail after the first target
   // is lifted. Start the second scan beyond the measured carrier clearance.
   scan('screen',Math.max(700,Math.ceil((readings.I+67)/5)*5),900,20);
   queue.push({kind:'last-reading'});
   continue;
  }
  if(row.kind==='last-reading'){
   readings.x=cursor('concave');readings.J=cursor('screen');
   s.evidence.push({source:'sensor-raster-and-native-cursors',...structuredClone(readings)});
   queue.shift();
   for(const id of ['concave','intermediate','screen'])inspect(id+':cursor');
   continue;
  }
  if(row.kind==='inspect'){
   queue.shift();
   if(row.id.endsWith(':cursor')){
    const id=row.id.split(':')[0],p=project(FRONT,[s.devices[id].x+opticalPlaneOffset(s,id),-47,26.6]);
    return {action:'look',horizontal:-18,vertical:40,zoom:6,focus_x:p.x,focus_y:p.y};
   }
   const d=opticalHead(s.devices[row.id]);
   return {action:'look',horizontal:-108,vertical:-24,zoom:8,
    focus_x:project(getView(),[d.x-3.1,d.y,d.z]).x,focus_y:project(getView(),[d.x-3.1,d.y,d.z]).y};
  }
  throw Error('Unknown concave reference stage');
 }}};
}
