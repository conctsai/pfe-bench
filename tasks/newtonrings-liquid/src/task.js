import {createNewtonringsWorld} from './world.js';
import {makeNewtonringsRenderer,FRONT} from './render.js';
import {look,cameraDelta} from '../shared/stage.js';
import {createNewtonringsPolicy} from './reference.js';
import {FLUID_FRONT} from '../newtonrings-liquid/geometry.js';
export async function createNewtonringsTask({config,canvas,renderSize}){
 const world=await createNewtonringsWorld(config),s=world.state,renderer=makeNewtonringsRenderer(canvas,s,renderSize);
 const home=s.fluid?FLUID_FRONT:FRONT;let view=structuredClone(home),queued=null;
 function render(){renderer.render(view);}
 function act(a){if(s.phase!=='active')throw Error('Session ended');s.action_index++;let target=null;
  if(['pick','press','turn'].includes(a.action)){target=renderer.hit(a.x,a.y,a.action)?.id??null;s.clicks.push({step:s.action_index,action:a.action,target});}
  if(['look','front'].includes(a.action))view=look(view,a,renderer,home);else if(a.action==='pick')world.pick(target);else if(a.action==='move')world.move(cameraDelta(view,a));else if(a.action==='rotate')world.rotate(a);else if(a.action==='release')world.release();else if(a.action==='press')world.press(target);else if(a.action==='turn')world.turn(target,a.turns);else if(a.action==='wait')world.advance(a.seconds);else if(a.action==='answer')world.answer(a);
 }
 const policy=createNewtonringsPolicy(s,renderer,()=>view,world.reading);render();
 return {submit(a){queued=structuredClone(a);},advance(){if(queued){act(queued);queued=null;}},render,snapshot:()=>({...structuredClone(s),camera:structuredClone(view),physics:world.audit()}),status:()=>({phase:s.phase}),nextReference:()=>policy.next(),human:{hit:(x,y)=>renderer.hit(x,y),controlPoint:id=>renderer.controlPoint(id,view),setCamera(v){view={...view,...v};},world,renderer},destroy(){renderer.destroy();world.destroy();}};
}
