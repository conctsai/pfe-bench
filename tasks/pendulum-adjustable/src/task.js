import {createPendulumWorld} from './world.js';
import {makePendulumRenderer,FRONT} from './render.js';
import {look,cameraDelta} from '../shared/stage.js';
import {DAMPING_FRONT} from '../pendulum-damping/scale.js';
import {createDampingPolicy} from '../pendulum-damping/reference.js';
import {createPendulumPolicy} from './reference.js';
export async function createPendulumTask({config,canvas,renderSize}){
 const world=await createPendulumWorld(config),s=world.state,renderer=makePendulumRenderer(canvas,s,renderSize);
 const damping=s.task==='pendulum-damping',front=damping?DAMPING_FRONT:FRONT;
 let view=structuredClone(front),queued=null;
 function render(){renderer.render(view);}
 function act(a){
  if(s.phase!=='active')throw Error('Session ended');s.action_index++;let target=null;
  if(['pick','press','turn'].includes(a.action)){target=renderer.hit(a.x,a.y,a.action)?.id??null;s.clicks.push({step:s.action_index,action:a.action,target});}
  if(['look','front'].includes(a.action))view=look(view,a,renderer,front);else if(a.action==='pick')world.pick(target);else if(a.action==='move')world.move(cameraDelta(view,a));else if(a.action==='rotate')world.rotate(a);else if(a.action==='release')world.release();else if(a.action==='press')world.press(target);else if(a.action==='turn')world.turn(target,a.turns);else if(a.action==='wait')world.advance(a.seconds);else if(a.action==='answer')world.answer(a);
 }
 function snapshot(){return {...structuredClone(s),camera:structuredClone(view),physics:world.audit()};}
 const policy=(damping?createDampingPolicy:createPendulumPolicy)(s,renderer,()=>view);render();
 return {submit(a){queued=structuredClone(a);},advance(){if(queued){act(queued);queued=null;}},render,snapshot,status:()=>({phase:s.phase}),nextReference:()=>policy.next(),human:{hit:(x,y)=>renderer.hit(x,y),controlPoint:id=>renderer.controlPoint(id,view),setCamera(v){view={...view,...v};},world},destroy(){renderer.destroy();world.destroy();}};
}
