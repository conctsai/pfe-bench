import {project} from '../shared/stage.js';
import {trackPoint,hangerPoint} from './geometry.js';
import {levelReading} from './physics.js';
import {DOCK_X,HANGER} from '../airtrack-loads/geometry.js';
import {fitDampedTrials,accelerationFromTransit} from './measurement.js';

const GATES=[350,700];

export function createLoadsPolicy(s,renderer,getView,readings){
 const queue=[],trials=[];
 let phase='setup',levelStep=2,trial=0,waits=0;
 const front=()=>queue.push({action:'front'});
 const pick=id=>queue.push({kind:'click',action:'pick',id});
 const press=id=>queue.push({kind:'click',action:'press',id});
 const turn=(id,turns)=>queue.push({kind:'click',action:'turn',id,turns});
 const release=()=>queue.push({action:'release'});
 const inspect=(point,zoom,vertical=0,horizontal=0)=>queue.push({kind:'inspect',point,zoom,vertical,horizontal});
 function relocate(id,x){
  front();pick(id);queue.push({kind:'move',id,point:[x,null,null]});release();
 }
 const dock=()=>{
  front();
  pick('cart');
  queue.push({kind:'move',id:'cart',point:[DOCK_X,null,null]});
  press('brake');
  release();
 };
 function inspectHanger(zoom){
  const p=hangerPoint(s);
  inspect([p[0],-19.25,p[2]+HANGER.baseTop+1],zoom,23,24);
 }
 function mountPlate(w){
  front();
  inspect([w.position[0],w.position[1]-9,w.position[2]+w.height/2],5.5,55,20);
  pick(w.id);
  front();
  inspectHanger(3.6);
  const hp=hangerPoint(s);
  const top=s.ballast.weights.reduce((height,other)=>other.seat?Math.max(height,other.position[2]+other.height/2):height,hp[2]+HANGER.baseTop);
  queue.push(
   {kind:'move',id:w.id,point:[null,null,top+w.height/2+.72]},
   {kind:'move',id:w.id,point:[hp[0],null,null]},
   {kind:'move',id:w.id,point:[null,0,null]},
   {action:'release'},
   {action:'wait',seconds:.065},
   {kind:'seated',id:w.id}
  );
 }
 function startTrial(){
  front();
  press('reset');
  press('brake');
  waits=0;
 }
 return {next(){for(;;){
  if(queue.length){
   const q=queue[0];
   if(q.kind==='level'){
    const bubble=levelReading(s);
    if(bubble===0){queue.shift();continue;}
    const point=renderer.controlPoint('level',getView());
    if(!point||levelStep<.0001)throw Error('Unable to level the track');
    const turns=-Math.sign(bubble)*levelStep;
    levelStep/=2;
    return {action:'turn',...point,turns};
   }
   if(q.kind==='move'){
    const w=s.ballast.weights.find(p=>p.id===q.id);
    const current=w?w.position:[q.id==='cart'?s.x:s.gates[Number(q.id.at(-1))-1],0,0];
    const delta=q.point.map((p,i)=>p===null?0:p-current[i]),length=Math.hypot(...delta);
    if(length<.011){queue.shift();continue;}
    if((q.retries=(q.retries??0)+1)>8)throw Error('Could not move '+q.id+' to the intended location');
    const factor=Math.min(1,240/length);
    return {action:'move',right:delta[0]*factor,down:delta[1]*factor,lift:delta[2]*factor,frame:'world'};
   }
   queue.shift();
   if(q.kind==='seated'){
    if(!s.ballast.weights.find(w=>w.id===q.id)?.seat)throw Error('Plate did not settle on the hanger');
    continue;
   }
   if(q.kind==='click'){
    const point=renderer.controlPoint(q.id,getView());
    if(!point)throw Error('Occluded control '+q.id);
    return q.action==='turn'?{action:q.action,...point,turns:q.turns}:{action:q.action,...point};
   }
   if(q.kind==='inspect'){
    const v=getView(),point=project(v,q.point);
    return {action:'look',horizontal:q.horizontal-v.horizontal,vertical:q.vertical-v.vertical,zoom:q.zoom/v.zoom,focus_x:point.x,focus_y:point.y};
   }
   return q;
  }
  if(phase==='setup'){
   inspect(trackPoint(s,[s.x,-1.2,359]),5,0);
   front();
   inspect([746,-122,100.3],5,65);
   front();
   queue.push({kind:'level'});
   for(const [i,x] of [[1,830],[0,GATES[0]],[1,GATES[1]]]){
    turn(`gate${i+1}:lock`,-1);
    relocate(`gate${i+1}`,x);
    turn(`gate${i+1}:lock`,1);
   }
   if(!s.air)press('air');
   if(!s.power)press('power');
   dock();
   phase='load';
   continue;
  }
  if(phase==='load'){
   if(trial===0){front();inspectHanger(5.1);}
   else mountPlate(s.ballast.weights[trial-1]);
   startTrial();
   phase='run';
   continue;
  }
  if(phase==='run'){
   const r=readings();
   if(r.T===null||r.t2===null){
    if(++waits>6)throw Error('No complete optical record');
    return {action:'wait',seconds:1};
   }
   inspect([440,-261.3,166],4.5);
   if(s.instrument.timer==='counter'&&Math.round(s.selector)!==2)turn('selector',(2-s.selector)/4);
   phase='read';
   continue;
  }
  if(phase==='read'){
   const r=readings();
   const record={
    T:r.T,t1:r.t1,t2:r.t2,width:Number(s.flagWidth.toFixed(2)),start:DOCK_X,gate1:GATES[0],gate2:GATES[1],
    hangingMass:Number((s.ballast.baseMass+s.ballast.weights.slice(0,trial).reduce((sum,w)=>sum+w.mass,0)).toFixed(5)),
    step:s.action_index
   };
   record.acceleration=accelerationFromTransit(record);
   trials.push(record);
   s.evidence.push({source:'photogate-transit-and-calibration',...record});
   if(++trial<3){
    dock();
    phase='load';
    continue;
   }
   // Derive the nuisance correction from the independent raw J and r
   // inscriptions. The former direct J/r² inscription has been removed.
   const radiusM=.020;
   const printedInertia=Number((s.pulleyEquivalent*radiusM**2).toExponential(5));
   const fit=fitDampedTrials(trials,printedInertia/radiusM**2);
   phase='done';
   return {action:'answer',m:Number(fit.m.toFixed(5)),g:Number(fit.g.toFixed(4))};
  }
  return null;
 }}};
}

