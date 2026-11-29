import {look,cameraDelta} from '../shared/stage.js';
import {D} from './differential-geometry.js';
import {createDifferentialWorld} from './differential-world.js';
import {makeDifferentialRenderer} from './differential-render.js';
import {createDifferentialPolicy} from './differential-reference.js';

// Async equivalent of createBenchTask: Rapier is initialized before rendering.
// Identical queued public actions, author/human hooks and recorder contract.
export async function createDifferentialTask({config,canvas,renderSize=[2560,1440]}){
 const world=await createDifferentialWorld(config),s=world.state;
 const renderer=makeDifferentialRenderer(canvas,s,renderSize,world.measurement);
 let view=structuredClone(D.front),queued=null;
 const render=()=>renderer.render(view);
 function act(a){
  if(s.phase!=='active')throw Error('Session ended');
  s.action_index++;let target=null;
  if(['pick','turn','press'].includes(a.action)){
   target=renderer.hit(a.x,a.y,a.action)?.id??null;
   s.clicks.push({step:s.action_index,action:a.action,target});
  }
  if(a.action==='look'||a.action==='front')view=look(view,a,renderer,D.front);
  else if(a.action==='pick')world.pick(target);
  else if(a.action==='move')world.move(cameraDelta(view,a));
  else if(a.action==='rotate')world.rotate(a);
  else if(a.action==='release')world.release();
  else if(a.action==='turn')world.turn(target,a.turns);
  else if(a.action==='press')world.press(target);
  else if(a.action==='wait')world.advance(a.seconds);
  else if(a.action==='answer')world.answer(a);
 }
 const policy=createDifferentialPolicy(s,renderer,()=>view,world.measurement);render();
 return {
  submit(a){queued=structuredClone(a);},
  advance(){if(queued){const a=queued;queued=null;act(a);}},render,
  snapshot:()=>({...structuredClone(s),camera:structuredClone(view),physics:world.audit(),measurement:world.measurement()}),
  status:()=>({phase:s.phase}),nextReference:()=>policy.next(),
  reopenForOperator(){const result=structuredClone(s.result);s.result=null;s.phase='active';return {result};},
  human:{world,hit:(x,y)=>renderer.hit(x,y),controlPoint:id=>renderer.controlPoint(id,view),setCamera(v){view={...view,...v};}},
  destroy(){renderer.destroy();world.destroy();},
 };
}
