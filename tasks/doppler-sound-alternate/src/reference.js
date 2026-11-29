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
  note('overview','由小车运动产生的超声频移测量介质声速',false);
  yield* photo('track','观察导轨、固定超声端和小车',trackView(state));
  yield front();
  yield* photo('trolley',state.variant==='echo'?'检查小车反射板和轨道':'检查小车上的超声接收器和轨道',trolleyView(state));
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
   const motion=direction===1?'远离':'接近';
   yield* photo(key,motion+'时的车速 '+speed.toFixed(3)+' m/s，接收频率 '+frequency.toFixed(1)+' Hz',meterView(state));
   yield front();
  }
  if(state.running)yield camera.hit('run','press');
  if(state.v!==0)yield wait(.16);
  const c=estimates.reduce((a,b)=>a+b,0)/estimates.length;
  note('result','结合两个方向的频移，求得介质声速约 '+c.toFixed(1)+' m/s',true,5.5);
  yield {action:'answer',c};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
