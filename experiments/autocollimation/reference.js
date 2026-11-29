import {project} from '../shared/stage.js';
import {opticalPlaneOffset} from '../optics/geometry.js';
import {RETURN_HEAD as HEAD,SCREEN_DISTANCE,MIRROR,mirrorLead} from './geometry.js';

const GRID=[139,151,163,175,187,199,211,223];
const halfTick=x=>Math.round(x*2)/2;

export function createReturnPolicy(s,renderer,getView){
 const queue=[],samples=[];
 let phase='setup',scan=[],index=0,axis=0,adjusts=0,probe=null,homed=false,alignedFine=false,nearMirror=false,focused=null;
 const lens=s.devices.lens,source=s.devices.source,mirror=s.devices.mirror;
 const front=()=>queue.push({action:'front'});
 const inspect=(point,zoom,horizontal=0,vertical=10)=>queue.push({kind:'view',point,zoom,horizontal,vertical});
 function click(action,id,extra={}){queue.push({kind:'click',action,id,...extra});}
 function turn(id,total){
  let left=total;
  while(Math.abs(left)>1e-8){
   const turns=Math.max(-20,Math.min(20,left));
   click('turn',id,{turns});left-=turns;
  }
 }
 function screenView(){
  front();inspect([source.x+HEAD.splitterX,source.y-SCREEN_DISTANCE,source.z],8,0,5);
  queue.push({action:'look',zoom:1.65});
 }
 function opticView(d){
  front();inspect([d.x,d.y-30,d.z-5],3.6,0,19);
 }
 function alignHeight(d){
  opticView(d);
  turn(d.id+':height',(source.z-d.z)/(s.instrument.mount==='fine'?2:5));
  turn(d.id+':lateral',source.y-d.y);
 }
 function position(x,device=lens){
  front();
  if(Math.abs(x-device.x)>38){
   click('pick',device.id);
   const total=x-device.x,n=Math.ceil(Math.abs(total)/215);
   for(let i=0;i<n;i++)queue.push({action:'move',right:total/n,down:0,lift:0,frame:'world'});
   queue.push({action:'release'});
  }else turn(device.id+':fine',(x-device.x)/2);
 }
 function adjust(name,turns){
  opticView(mirror);
  turn('mirror:'+name,turns);screenView();
 }
 function save(stage){
  const reading=renderer.screenReading('return');
  const row={source:'return-screen-raster',stage,step:s.action_index,
   rail:halfTick(lens.x+opticalPlaneOffset(s,'lens')),lensX:lens.x,mirrorX:mirror.x,reading};
  s.evidence.push(row);
  return row;
 }
 function newScan(values){scan=values;index=0;phase='scan';}
 const best=()=>samples.filter(r=>r.reading&&r.reading.flux>.46)
  .reduce((a,b)=>!a||b.reading.rms<a.reading.rms?b:a,null);

 return {next(){for(;;){
  if(queue.length){
   const q=queue.shift();
   if(q.kind==='view'){
    const v=getView(),p=project(v,q.point);
    return {action:'look',horizontal:q.horizontal-v.horizontal,vertical:q.vertical-v.vertical,
     zoom:Math.min(10,q.zoom/v.zoom),focus_x:Math.max(.001,Math.min(.999,p.x)),focus_y:Math.max(.001,Math.min(.999,p.y))};
   }
   if(q.kind==='click'){
    const p=renderer.controlPoint(q.id,getView());
    if(!p)throw Error('Occluded optical control '+q.id);
    return q.action==='turn'?{action:q.action,...p,turns:q.turns}:{action:q.action,...p};
   }
   return q;
  }
  if(phase==='setup'){
   alignHeight(lens);alignHeight(mirror);
   front();turn('lens:lock',-1);
   queue.push({action:'front'});
   phase='first';continue;
  }
  if(phase==='first'){
   position(source.x+195);screenView();phase='alignment';continue;
  }
  if(phase==='alignment'){
   const row=save(alignedFine?'fine-alignment':'initial-alignment'),r=row.reading;
   if(!r||r.flux<.10){
    if(homed)throw Error('No usable reflected image');
    homed=true;opticView(mirror);
    for(const name of ['yaw','pitch']){
     turn('mirror:'+name,-3*MIRROR.tiltLimit/mirrorLead(s));
     turn('mirror:'+name,MIRROR.tiltLimit/mirrorLead(s));
    }
    screenView();continue;
   }
   const name=axis===0?'yaw':'pitch',coordinate=r.centroid[axis];
   if(probe){
    const slope=(coordinate-probe.coordinate)/probe.turns;
    const turns=Math.abs(slope)>.025?Math.max(-16,Math.min(16,-coordinate/slope)):0;
    probe=null;adjusts++;
    if(Math.abs(turns)>.06){adjust(name,turns);continue;}
   }
   if(Math.abs(coordinate)>.06&&adjusts<3){
    const turns=.10/mirrorLead(s);
    probe={coordinate,turns};
    adjust(name,turns);continue;
   }
   adjusts=0;axis++;
   if(axis<2)continue;
   axis=0;
   if(!alignedFine){
    newScan(GRID.map(x=>source.x+x));continue;
   }
   const first=best();
   if(!first)throw Error('No focus bracket');
   newScan([-6,-4,-2,0,2,4,6].map(d=>first.lensX+d));
   continue;
  }
  if(phase==='scan'){
   if(index===scan.length){
    const first=best();
    if(!first)throw Error('No image survived scan');
    if(!nearMirror){
     position(first.lensX);screenView();phase='far-image';continue;
    }
    if(!alignedFine){
     position(first.lensX);screenView();alignedFine=true;phase='alignment';continue;
    }
    newScan([-1.4,-.7,0,.7,1.4].map(d=>first.lensX+d));phase='last-scan';continue;
   }
   position(scan[index]);screenView();phase='scan-read';continue;
  }
  if(phase==='last-scan'){
   if(index===scan.length){
    const final=best();
    position(final.lensX);screenView();phase='finished-image';continue;
   }
   position(scan[index]);screenView();phase='last-read';continue;
  }
  if(phase==='scan-read'||phase==='last-read'){
   samples.push(save(nearMirror?'focus-scan':'far-scan'));index++;
   phase=phase==='last-read'?'last-scan':'scan';continue;
  }
  if(phase==='far-image'){
   save('far-return');
   front();turn('mirror:lock',-1);
   position(source.x+340,mirror);screenView();
   phase='mirror-displacement';continue;
  }
  if(phase==='mirror-displacement'){
   save('mirror-displacement');
   nearMirror=true;homed=false;samples.length=0;
   newScan(GRID.map(x=>source.x+x));continue;
  }
  if(phase==='finished-image'){
   focused=save('focused-return');
   position(Math.min(1160,source.x+410),mirror);screenView();
   phase='verification-image';continue;
  }
  if(phase==='verification-image'){
   const final=save('focus-verification');
   if(!focused.reading||!final.reading||final.reading.flux<.75
    ||Math.abs(focused.reading.rms-final.reading.rms)>.08)throw Error('Focus changed with mirror position');
   const vertex=source.x+HEAD.objectX;
   front();inspect([vertex,-47,26.65],11,0,70);
   front();inspect([lens.x+opticalPlaneOffset(s,'lens'),-47,26.65],11,0,70);
   phase='answer';continue;
  }
  if(phase==='answer'){
   const a=halfTick(source.x+HEAD.objectX),b=halfTick(lens.x+opticalPlaneOffset(s,'lens'));
   s.evidence.push({source:'native-rail-ruler',stage:'answer',step:s.action_index,object:a,frontVertex:b});
   phase='done';return {action:'answer',f:b-a};
  }
  return null;
 }}};
}
