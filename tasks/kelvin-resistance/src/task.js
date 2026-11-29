import {createKelvinWorld} from './world.js';
import {makeKelvinRenderer} from './render.js';
import {createKelvinPolicy} from './reference.js';
import {FRONT} from './geometry.js';
import {look,cameraDelta} from '../shared/stage.js';

export async function createKelvinTask({config,canvas,renderSize}){
 const world=createKelvinWorld(config),s=world.state;
 const renderer=makeKelvinRenderer(canvas,s,renderSize);
 let view=structuredClone(FRONT),queued=null;
 function render(){renderer.render(view);}
 function act(a){
  if(s.phase!=='active')throw Error('Session ended');
  s.action_index++;
  let target=null;
  if(['pick','turn','press'].includes(a.action)){
   target=renderer.hit(a.x,a.y,a.action)?.id??null;
   s.clicks.push({step:s.action_index,action:a.action,target});
  }
  if(a.action==='look'||a.action==='front')view=look(view,a,renderer,FRONT);
  else if(a.action==='pick')world.pick(target);
  else if(a.action==='move')world.move(cameraDelta(view,a));
  else if(a.action==='rotate')world.rotate(a);
  else if(a.action==='release')world.release();
  else if(a.action==='turn')world.turn(target,a.turns);
  else if(a.action==='press')world.press(target);
  else if(a.action==='wait')world.advance(a.seconds);
  else if(a.action==='answer')world.answer(a);
 }
 const policy=createKelvinPolicy(s,renderer,()=>view,world.read);
 render();
 return {
  submit(a){queued=structuredClone(a);},advance(){if(queued){act(queued);queued=null;}},render,
  snapshot:()=>({...structuredClone(s),camera:structuredClone(view),physics:renderer.audit()}),
  status:()=>({phase:s.phase}),nextReference:()=>policy.next(),
  human:{world,hit:(x,y)=>renderer.hit(x,y),controlPoint:id=>renderer.controlPoint(id,view),setCamera(v){view={...view,...v};}},
  destroy(){renderer.destroy();world.destroy();},
 };
}
