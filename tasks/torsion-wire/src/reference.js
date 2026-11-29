import {project} from '../shared/stage.js';
import {CONTROL,RULER,TIMER,WIRE_LO,gaugeDisplay,gaugeZ,rotated,sideSign} from './geometry.js';
import {inferModulus} from './physics.js';

const RAD=Math.PI/180;
const TARGETS=[54,126];

export function createTorsionPolicy(s,renderer,getView,readings){
 const queue=[],trials=[];
 let phase='setup',trial=0,diameter=null,length=null,weight=null,waits=0,previousAngle=null,previousTime=null,lastCross=null,observedPeriod=null,count=0;
 const front=()=>queue.push({action:'front'});
 const click=(action,id,extra={})=>queue.push({kind:'click',action,id,...extra});
 const press=id=>click('press',id);
 const turn=(id,turns)=>click('turn',id,{turns});
 const pick=id=>click('pick',id);
 const release=()=>queue.push({action:'release'});
 const inspect=(point,zoom,horizontal=0,vertical=16)=>queue.push({kind:'inspect',point,zoom,horizontal,vertical});
 const weightPoint=i=>rotated([sideSign(i)*s.radii[i],-8,170],s.theta);
 function brakeView(){front();inspect(CONTROL.brake,3,-7,19);}
 function timerView(){front();inspect(TIMER,6,0,7);}
 function rotorView(){front();inspect(rotated(CONTROL.handle,s.theta),3,-14,27);}
 function calibrations(){
  front();inspect([35,-20,gaugeZ(s)],4.5,-14,12);
  turn('gauge',10);
  front();inspect(gaugeDisplay(s),10,0,4);
  queue.push({kind:'diameter'});
  front();inspect([35,-20,gaugeZ(s)],4.5,-14,12);
  turn('gauge',-6);
  front();inspect([-47,RULER.y,WIRE_LO+s.length],9,0,0);
  front();inspect([-47,RULER.y,WIRE_LO],8,0,0);
  queue.push({kind:'length'});
 }
 function setRadius(i){
  front();inspect(weightPoint(i),5,0,62);
  turn('clamp:'+i,-1);
  pick('mass:'+i);
  const d=sideSign(i)*(TARGETS[trial]-s.radii[i]);
  queue.push({action:'move',right:d*Math.cos(s.theta),down:d*Math.sin(s.theta),lift:0,frame:'world'});
  release();
  front();inspect(rotated([sideSign(i)*TARGETS[trial],-8,170],s.theta),5,0,62);
  turn('clamp:'+i,1);
 }

 return {next(){for(;;){
  if(queue.length){
   const q=queue.shift();
   if(q.kind==='click'){
    const point=renderer.controlPoint(q.id,getView());
    if(!point)throw Error('Occluded torsion control '+q.id);
    const action={action:q.action,...point};
    if(q.action==='turn')action.turns=q.turns;
    return action;
   }
   if(q.kind==='inspect'){
    const v=getView(),point=project(v,q.point);
    const focus_x=Math.min(.999,Math.max(.001,point.x)),focus_y=Math.min(.999,Math.max(.001,point.y));
    return {action:'look',horizontal:q.horizontal-v.horizontal,vertical:q.vertical-v.vertical,zoom:Math.min(10,q.zoom/v.zoom),focus_x,focus_y};
   }
   if(q.kind==='diameter'){
    diameter=readings().gauge;
    s.evidence.push({step:s.action_index,source:'contact-gauge',diameter});
    continue;
   }
   if(q.kind==='length'){
    length=Math.round(WIRE_LO+s.length)-Math.round(WIRE_LO);
    s.evidence.push({step:s.action_index,source:'witness-and-ruler',length});
    continue;
   }
   return q;
  }
  if(phase==='setup'){
   if(!s.braked){brakeView();press('brake');}
   calibrations();phase='position';continue;
  }
  if(phase==='position'){
   setRadius(0);setRadius(1);
   phase='launch';continue;
  }
  if(phase==='launch'){
   weight=Number((s.mass*1000).toFixed(1))/1000;
   timerView();press('timer:reset');
   brakeView();press('brake');rotorView();pick('rotor');
   queue.push({action:'rotate',pitch:0,yaw:0,roll:-10-s.theta/RAD});release();
   front();
   phase='run';waits=0;previousAngle=null;previousTime=null;lastCross=null;observedPeriod=null;count=0;continue;
  }
  if(phase==='run'){
   // Count observed returns of the rotor past its resting direction.
   // The instrument contains no automatic crossing detector or period counter.
   const angle=Math.round(s.theta/RAD*20)/20;
   const crossed=previousAngle!==null&&previousAngle<0&&angle>=0;
   const observedSpeed=previousTime===null?0:(angle-previousAngle)/(s.time-previousTime);
   previousAngle=angle;previousTime=s.time;
   if(crossed){
    if(lastCross===null){lastCross=s.time;const p=renderer.controlPoint('timer:start',getView());if(!p)throw Error('Stopwatch start occluded');return {action:'press',...p};}
    observedPeriod=s.time-lastCross;lastCross=s.time;
    if(++count===5){timerView();press('timer:start');phase='read';continue;}
   }
   if(++waits>180)throw Error('Five visual returns not resolved');
   if(observedPeriod){const remaining=.94*observedPeriod-(s.time-lastCross);if(remaining>.04)return {action:'wait',seconds:Math.min(2,remaining)};}
   // Coarse traversal, then fine approach inferred from consecutive visible angles.
   const degreesPerSecond=observedSpeed;
   const near=angle<0&&degreesPerSecond>0?-angle/degreesPerSecond:Infinity;
   return {action:'wait',seconds:Math.min(.2,Math.max(.004,near*.8))};
  }
  if(phase==='read'){
   const {elapsed}=readings().gate,cycles=count;
   const radii=s.radii.map(v=>Math.round(v));
   const row={elapsed,cycles,radii};
   trials.push(row);s.evidence.push({step:s.action_index,source:'manual-stopwatch-visual-count-and-radial-rulers',...row});
   if(++trial<2){brakeView();press('brake');phase='position';continue;}
   const G=Number(inferModulus(diameter,length,weight,...trials).toFixed(4));
   phase='done';
   return {action:'answer',G};
  }
  return null;
 }}};
}
