import {referenceTools,nearest} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {meterView,trackView,trolleyView} from './render.js';
import {createPositionPolicy} from './position-reference.js';
import {createEchoPositionPolicy} from './echo-reference.js';

export function createPolicy(state,renderer,view,readDisplay) {
 if(state.velocityReadout==='position-time')
  return state.variant==='echo'
   ? createEchoPositionPolicy(state,renderer,view,readDisplay)
   : createPositionPolicy(state,renderer,view);
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);

 function* photo(name,caption,pose) {
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }

 function* actions() {
  note('overview','Measurement of the speed of sound in a medium by the motion of a small car generating ultrasonic frequency shift',false);
  yield* photo('track','Observe the guide rails, fixed ultrasonic end, and the trolley.',trackView(state));
  yield front();
  yield* photo('trolley',state.variant==='echo'?'Checking the reflection plate and track of the car':'Checking the ultrasonic receiver and track on the car',trolleyView(state));
  yield front();
  yield* turnTo('speed',1.45,()=>state.targetSpeed,G.speedPitch);
  const estimates=[];
  for(const [key,direction] of [['receding',1],['approaching',-1]]){
   if(state.running)yield camera.hit('run','press');
   if(state.v!==0)yield wait(.16);
   yield camera.hit('clear','press');
   if(state.direction!==direction)yield camera.hit('direction','press');
   yield camera.hit('run','press');
   for(let i=0;i<4&&state.frequencyHz===null;i++)yield wait(.16);
   if(state.frequencyHz===null||state.sampleSpeed===null)throw Error('No complete moving frequency gate');
   const frequency=nearest(state.frequencyHz,.1);
   const speed=nearest(state.sampleSpeed,.001);
   const df=G.sourceHz-frequency;
   estimates.push(speed*(state.variant==='echo'?G.sourceHz+frequency:G.sourceHz)/df);
   summary.readings.push({direction,frequency,speed});
   const motion=direction===1?'keep away':'approach';
   yield* photo(key,motion+' cart speed = '+speed.toFixed(3)+' m/s, received frequency = '+frequency.toFixed(1)+' Hz',meterView(state));
   yield front();
  }
  if(state.running)yield camera.hit('run','press');
  if(state.v!==0)yield wait(.16);
  const c=estimates.reduce((a,b)=>a+b,0)/estimates.length;
  note('result','Combining the frequency shifts in both directions gives a sound speed of about '+c.toFixed(1)+' m/s',true,5.5);
  yield {action:'answer',c};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
