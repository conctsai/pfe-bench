// Author-assisted identity tracking and rendered control targeting. Answers
// use native reticle centroids, stopwatch, voltmeter and calibration labels.
import {project} from '../shared/stage.js';
import {opticalSpots,OPTICS} from './geometry.js';
import {lineSlope,chargeFromMotion,commonCharge} from './physics.js';
export function createOildropPolicy(s,renderer,getView,world){
 let queue=[],phase='init',done=false,target=null,lastSerial=0,cycle=0,points=[],down=[],up=[],chosenV=1000,predictedUp=.00013,probeStart=null,known=null,volts=1000,charges=[],attempts=0,focusRows=[],legs=[],measurements=[],fit=null;
 const click=(action,id,extra={})=>{const p=renderer.controlPoint(id,getView());if(!p)throw Error('Occluded control '+id);return {action,...p,...extra};};
 const inspect=(point,zoom=4.5,vertical=0)=>({kind:'inspect',point,zoom,vertical}),view=()=>inspect([590,-118,170],1.9),focusView=()=>inspect([590,-118,222],3.0);
 const sample=()=>{const p=world.readSpot(target);return p?{t:world.readClock(),z:(OPTICS.pixels/2-p.v)*OPTICS.field/OPTICS.pixels}:null;};
 function startNew(){if(attempts++>=24)throw Error('Insufficient measurable droplets');lastSerial=s.serial;queue=[{action:'front'}];if(s.field)queue.push({kind:'press',id:'field'});if(s.compression>.05)queue.push({action:'wait',seconds:.35});queue.push({kind:'press',id:'spray'},focusView(),{kind:'select'});phase='setup';}
 function failDrop(){phase='new';target=null;queue=[];}
 function beginLeg(kind){phase=kind;points=[sample()];if(!points[0])failDrop();}
 return {report:()=>done?structuredClone({kind:'author-assisted native reticle / clock / voltmeter readings',known,measurements,fit}):null,next(){for(;;){
  if(done)return null;
  if(queue.length){const q=queue[0];
   if(q.kind==='voltage'){const difference=q.value-world.readVoltage();if(Math.abs(difference)<.05){queue.shift();continue;}return click('turn','voltage:coarse',{turns:Math.max(-20,Math.min(20,difference/25))});}
   queue.shift();if(q.action)return q;if(['turn','press'].includes(q.kind))return click(q.kind,q.id,q.kind==='turn'?{turns:q.turns}:{});
   if(q.kind==='inspect'){const p=project(getView(),q.point),v=getView();return {action:'look',horizontal:-v.horizontal,vertical:q.vertical-v.vertical,zoom:q.zoom/v.zoom,focus_x:p.x,focus_y:p.y};}
   if(q.kind==='known'){known=world.known();continue;}
   if(q.kind==='select'){
    const candidates=opticalSpots(s).filter(p=>p.id>lastSerial&&p.peak>8&&world.readSpot(p.id));candidates.sort((a,b)=>b.peak-a.peak);if(!candidates.length){failDrop();continue;}target=candidates[0].id;cycle=0;down=[];up=[];legs=[];focusRows=[];chosenV=1000;
    // Three visible PSF widths locate a focus minimum; particles do not move
    // while these ordinary knob turns and camera changes are performed.
    queue=[{action:'front'},{kind:'turn',id:'focus:coarse',turns:-2},focusView(),{kind:'focusRead',x:-1},{action:'front'},{kind:'turn',id:'focus:coarse',turns:2},focusView(),{kind:'focusRead',x:0},{action:'front'},{kind:'turn',id:'focus:coarse',turns:2},focusView(),{kind:'focusRead',x:1},{kind:'focusSolve'}];continue;
   }
   if(q.kind==='focusRead'){const p=world.readSpot(target);if(!p){failDrop();continue;}focusRows.push({x:q.x,y:p.sigma*p.sigma});continue;}
   if(q.kind==='focusSolve'){const [a,b,c]=focusRows,den=a.y-2*b.y+c.y,x=den>1e-5?Math.max(-1.4,Math.min(1.4,(a.y-c.y)/(2*den))):0;queue=[{action:'front'},{kind:'turn',id:'focus:coarse',turns:(x-1)*2},view(),{kind:'startFall'}];continue;}
   if(q.kind==='startFall'){beginLeg('fall');continue;}
   if(q.kind==='probe'){probeStart=sample();phase='probe';return {action:'wait',seconds:.2};}
   if(q.kind==='voltageRead'){volts=world.readVoltage();continue;}
   if(q.kind==='startRise'){beginLeg('rise');continue;}
  }
  if(phase==='init'){
   queue=[{action:'front'}];if(!s.lamp)queue.push({kind:'press',id:'lamp'});if(s.field)queue.push({kind:'press',id:'field'});if(s.polarity<0)queue.push({kind:'press',id:'polarity'});if(Math.abs(s.stage)>1e-10)queue.push({kind:'turn',id:'stage',turns:-s.stage/.0001});if(s.timerRunning)queue.push({kind:'press',id:'timer:start'});queue.push({kind:'press',id:'timer:reset'},{kind:'press',id:'timer:start'},inspect([775,-180,.3],3.4,70),{kind:'known'},{action:'front'});phase='new';continue;
  }
  if(phase==='new'){if(charges.length>=6){fit=commonCharge(charges,.03);done=true;return {action:'answer',e:Number(fit.e.toPrecision(7))};}startNew();continue;}
  if(phase==='probe'){
   const after=sample();if(!after||!probeStart||after.t===probeStart.t){failDrop();continue;}const vf=down[0],vr=(after.z-probeStart.z)/(after.t-probeStart.t);chosenV=Math.max(80,Math.min(1000,Math.round(1000*2*vf/Math.max(.00001,vf+vr))));predictedUp=Math.max(.00002,(vf+vr)*chosenV/1000-vf);queue=[{action:'front'},{kind:'voltage',value:chosenV},inspect([60,-228,155],4),{kind:'voltageRead'},{action:'front'},view(),{kind:'startRise'}];phase='setup';continue;
  }
  if(phase==='fall'||phase==='rise'){
   const p=sample();if(!p){failDrop();continue;}if(points.at(-1).t!==p.t)points.push(p);const falling=phase==='fall',edge=falling?-.00055:.00085,finished=points.length>=4&&(falling?p.z<=edge:p.z>=edge);
   if(finished){if(points.length<3){failDrop();continue;}const velocity=lineSlope(points);legs.push({kind:falling?'fall':'rise',cycle:cycle+1,points:structuredClone(points),slope:velocity});if(falling){const vf=-velocity;if(!(vf>0)){failDrop();continue;}down.push(vf);queue=[{action:'front'}];if(cycle===0)queue.push({kind:'voltage',value:1000});queue.push({kind:'press',id:'field'},view(),cycle===0?{kind:'probe'}:{kind:'startRise'});phase='setup';}
    else{if(!(velocity>0)){failDrop();continue;}up.push(velocity);predictedUp=velocity;cycle++;if(cycle>=1){const vf=down.reduce((a,b)=>a+b)/down.length,vr=up.reduce((a,b)=>a+b)/up.length,q=chargeFromMotion(vf,vr,volts,known);charges.push(q);measurements.push({number:charges.length,voltage:volts,vf,vr,q,legs:structuredClone(legs)});phase='new';}else{queue=[{action:'front'},{kind:'press',id:'field'},view(),{kind:'startFall'}];phase='setup';}}continue;
   }
   if(points.length>100){failDrop();continue;}const velocity=points.length>1?Math.abs(lineSlope(points)):(falling?(down.at(-1)??.00013):predictedUp),goal=falling?-.00060:.00090,dt=Math.max(.1,Math.min(2,.8*Math.abs(goal-p.z)/Math.max(velocity,.00004)));return {action:'wait',seconds:Math.round(dt*1000)/1000};
  }
 }}};
}
