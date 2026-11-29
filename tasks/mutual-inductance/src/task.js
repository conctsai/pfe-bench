import {look} from '../shared/stage.js';
import {FRONT} from './geometry.js';
import {createMutualWorld} from './world.js';
import {makeMutualRenderer} from './render.js';
import {createMutualPolicy} from './reference.js';

export async function createMutualTask({config,canvas,renderSize}){
 const world=await createMutualWorld(config),s=world.state;
 const renderer=makeMutualRenderer(canvas,s,world,renderSize);
 let view=structuredClone(FRONT),queued=null;
 const render=()=>renderer.render(view);
 function act(a){
  if(s.phase!=='active')throw Error('Session ended');
  s.action_index++;
  if(['look','front'].includes(a.action))view=look(view,a,renderer,FRONT);
  if(a.action==='turn'||a.action==='press'){
   const id=renderer.hit(a.x,a.y,a.action)?.id??null;
   s.clicks.push({step:s.action_index,action:a.action,target:id});
   if(a.action==='turn')world.turn(id,a.turns);
   else world.press(id);
  }
  if(a.action==='wait')world.advance(a.seconds);
  if(a.action==='answer')world.answer(a);
 }
 const policy=createMutualPolicy(s,renderer,()=>view);
 render();
 return {
  submit(action){queued=structuredClone(action);},
  advance(){if(queued){act(queued);queued=null;}},
  render,
  snapshot:()=>({...structuredClone(s),camera:structuredClone(view),physics:world.audit()}),
  status:()=>({phase:s.phase}),
  nextReference:()=>policy.next(),
  human:{hit:(x,y)=>renderer.hit(x,y),controlPoint:id=>renderer.controlPoint(id,view),setCamera(update){view={...view,...update};},world},
  destroy(){renderer.destroy();world.destroy();}
 };
}
