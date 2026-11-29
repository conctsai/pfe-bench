import {cameraDelta,look} from '../shared/stage.js';
import {FRONT} from './geometry.js';
import {createTorsionWorld} from './world.js';
import {makeTorsionRenderer} from './render.js';
import {createTorsionPolicy} from './reference.js';

export async function createTorsionTask({config,canvas,renderSize}){
 const world=await createTorsionWorld(config),s=world.state,renderer=makeTorsionRenderer(canvas,s,renderSize);
 let view=structuredClone(FRONT),queued=null;
 const render=()=>renderer.render(view);
 function act(a){
  if(s.phase!=='active')throw Error('Session ended');
  s.action_index++;
  let id=null;
  if(['pick','turn','press'].includes(a.action)){
   id=renderer.hit(a.x,a.y,a.action)?.id??null;
   s.clicks.push({step:s.action_index,action:a.action,target:id});
  }
  if(a.action==='front'||a.action==='look')view=look(view,a,renderer,FRONT);
  else if(a.action==='pick')world.pick(id);
  else if(a.action==='turn')world.turn(id,a.turns);
  else if(a.action==='move')world.move(cameraDelta(view,a));
  else if(a.action==='press')world.press(id);
  else if(a.action==='rotate')world.rotate(a);
  else if(a.action==='release')world.release();
  else if(a.action==='wait')world.advance(a.seconds);
  else if(a.action==='answer')world.answer(a);
 }
 const policy=createTorsionPolicy(s,renderer,()=>view,world.readings);
 render();
 return {
  submit(a){queued=structuredClone(a);},
  advance(){if(queued){act(queued);queued=null;}},
  render,snapshot:()=>({...structuredClone(s),camera:structuredClone(view),physics:world.audit()}),
  status:()=>({phase:s.phase}),nextReference:()=>policy.next(),
  human:{hit:(x,y)=>renderer.hit(x,y),controlPoint:id=>renderer.controlPoint(id,view),setCamera(v){view={...view,...v};},world},
  destroy(){renderer.destroy();world.destroy();}
 };
}
