import {createPhotoelectricWorld} from './world.js';
import {makePhotoelectricRenderer,FRONT} from './render.js';
import {look,cameraDelta} from '../shared/stage.js';
import {createPhotoelectricPolicy} from './reference.js';
import {createBenchTask} from '../shared/bench-task.js';
import {createSelfChargingWorld} from './self-charging-world.js';
import {makeSelfChargingRenderer,FRONT as CHARGING_FRONT} from './self-charging-render.js';
import {createSelfChargingPolicy} from './self-charging-reference.js';
export async function createPhotoelectricTask({config,canvas,renderSize=[2560,1440]}){
 if(config.task==='photoelectric'&&config.instrument?.design==='self-charging')return createBenchTask(
  {config,canvas,renderSize},
  {createWorld:createSelfChargingWorld,makeRenderer:makeSelfChargingRenderer,createPolicy:createSelfChargingPolicy,front:CHARGING_FRONT});
 const world=await createPhotoelectricWorld(config),s=world.state,renderer=makePhotoelectricRenderer(canvas,s,renderSize);let view=structuredClone(FRONT),queued=null;
 function render(){renderer.render(view);}
 function act(a){if(s.phase!=='active')throw Error('Session ended');s.action_index++;let target=null;if(['pick','press','turn'].includes(a.action)){target=renderer.hit(a.x,a.y,a.action)?.id??null;s.clicks.push({step:s.action_index,action:a.action,target});}if(['look','front'].includes(a.action))view=look(view,a,renderer,FRONT);else if(a.action==='pick')world.pick(target);else if(a.action==='move')world.move(cameraDelta(view,a));else if(a.action==='rotate')world.rotate(a);else if(a.action==='release')world.release();else if(a.action==='press')world.press(target);else if(a.action==='turn')world.turn(target,a.turns);else if(a.action==='wait')world.advance(a.seconds);else if(a.action==='answer')world.answer(a);}
 const policy=createPhotoelectricPolicy(s,renderer,()=>view);render();return {submit(a){queued=structuredClone(a);},advance(){if(queued){act(queued);queued=null;}},render,snapshot:()=>({...structuredClone(s),camera:structuredClone(view),physics:world.audit()}),status:()=>({phase:s.phase}),nextReference:()=>policy.next(),human:{hit:(x,y)=>renderer.hit(x,y),controlPoint:id=>renderer.controlPoint(id,view),setCamera(v){view={...view,...v};},world},destroy(){renderer.destroy();world.destroy();}};
}
