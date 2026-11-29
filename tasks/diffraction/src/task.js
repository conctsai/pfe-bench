import {createDiffractionWorld} from './world.js';
import {makeDiffractionRenderer,FRONT} from './render.js';
import {look,cameraDelta} from '../shared/stage.js';
import {createDiffractionPolicy} from './reference.js';
export async function createDiffractionTask({config,canvas}){
 const world=await createDiffractionWorld(config),s=world.state,renderer=makeDiffractionRenderer(canvas,s);let view=structuredClone(FRONT),queued=null;
 function render(){renderer.render(view);}
 function act(a){if(s.phase!=='active')throw Error('Session ended');s.action_index++;let target=null;
  if(['pick','turn','press'].includes(a.action)){target=renderer.hit(a.x,a.y,a.action)?.id??null;s.clicks.push({step:s.action_index,action:a.action,target});}
  if(a.action==='front'||a.action==='look')view=look(view,a,renderer,FRONT);
  else if(a.action==='pick')world.pick(target);else if(a.action==='release')world.release();else if(a.action==='move')world.move(cameraDelta(view,a));
  else if(a.action==='rotate')world.rotate(a);else if(a.action==='turn')world.turn(target,a.turns);else if(a.action==='press')world.press(target);
  else if(a.action==='wait')world.advance(a.seconds);else if(a.action==='answer')world.answer(a);
 }
 const policy=createDiffractionPolicy(s,renderer,()=>view);render();
 return {submit(a){queued=structuredClone(a);},advance(){if(queued){act(queued);queued=null;}},render,status:()=>({phase:s.phase}),snapshot:()=>({...structuredClone(s),camera:structuredClone(view),physics:world.audit()}),nextReference:()=>policy.next(),human:{world,hit:(x,y)=>renderer.hit(x,y),controlPoint:id=>renderer.controlPoint(id,view),setCamera(v){view={...view,...v};}},destroy(){renderer.destroy();world.destroy();}};
}
