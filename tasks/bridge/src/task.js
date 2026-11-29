import {createBridgeWorld} from './world.js';
import {makeBridgeRenderer,FRONT} from './render.js';
import {look} from '../shared/stage.js';
import {createBridgePolicy} from './reference.js';
import {createMeterBridgeTask} from './meter-task.js';
export async function createBridgeTask(options){
 if(options.config.task==='bridge'&&options.config.instrument?.design==='meter-bridge')return createMeterBridgeTask(options);
 return createLegacyBridgeTask(options);
}
async function createLegacyBridgeTask({config,canvas,world:existingWorld=null,rendererFactory=makeBridgeRenderer,renderSize=[2560,1440]}){
 const world=existingWorld??createBridgeWorld(config),s=world.state,renderer=rendererFactory(canvas,s,renderSize);let view=structuredClone(FRONT),queued=null,maxPenetration=0;
 function render(){renderer.render(view);maxPenetration=Math.max(maxPenetration,renderer.audit().max_penetration);}
 function act(a){
  if(s.phase!=='active')throw Error('Session ended');s.action_index++;let target=null;
  if(['pick','press','turn'].includes(a.action)){target=renderer.hit(a.x,a.y,a.action)?.id??null;s.clicks.push({step:s.action_index,action:a.action,target});}
  if(['look','front'].includes(a.action))view=look(view,a,renderer,FRONT);
  else if(a.action==='turn')world.turn(target,a.turns);
  else if(a.action==='press')world.press(target);
  else if(a.action==='wait')world.advance(a.seconds);
  else if(a.action==='answer')world.answer(a);
 }
 function snapshot(){return {...structuredClone(s),camera:structuredClone(view),physics:{...renderer.audit(),max_recorded_penetration:maxPenetration},measurement:world.measurement()};}
 const policy=createBridgePolicy(s,renderer,()=>view);render();
 return {submit(a){queued=structuredClone(a);},advance(){if(queued){act(queued);queued=null;}},render,snapshot,status:()=>({phase:s.phase}),nextReference:()=>policy.next(),human:{hit:(x,y)=>renderer.hit(x,y),controlPoint:id=>renderer.controlPoint(id,view),setCamera(v){view={...view,...v};},world},destroy(){renderer.destroy();world.destroy();}};
}
