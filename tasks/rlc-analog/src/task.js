import {createRlcWorld} from './world.js';
import {makeRlcRenderer,FRONT} from './render.js';
import {look} from '../shared/stage.js';
import {createRlcPolicy} from './reference.js';
import {createCapacitorPolicy} from '../rlc-capacitor/reference.js';
export async function createRlcTask({config,canvas,renderSize}){
 const world=createRlcWorld(config),s=world.state,renderer=makeRlcRenderer(canvas,s,world,renderSize);let view=structuredClone(FRONT),queued=null;
 function render(){renderer.render(view);}
 function act(a){if(s.phase!=='active')throw Error('Session ended');s.action_index++;let target=null;
  if(['pick','press','turn'].includes(a.action)){target=renderer.hit(a.x,a.y,a.action)?.id??null;s.clicks.push({step:s.action_index,action:a.action,target});}
  if(['look','front'].includes(a.action))view=look(view,a,renderer,FRONT);else if(a.action==='press')world.press(target);else if(a.action==='turn')world.turn(target,a.turns);else if(a.action==='wait')world.advance(a.seconds);else if(a.action==='answer')world.answer(a);
  // Fixed, connected bench instruments cannot be picked up by generic manipulation.
 }
 const policy=s.task==='rlc-capacitor'?createCapacitorPolicy(s,renderer,()=>view,world.readTransfer):createRlcPolicy(s,renderer,()=>view,{scope:hints=>renderer.native.scope(view,hints),xy:levels=>renderer.native.xy(view,levels),panel:()=>renderer.native.panel(view),ranges:()=>renderer.native.ranges(view)});render();
 return {submit(a){queued=structuredClone(a);},advance(){if(queued){act(queued);queued=null;}},render,snapshot:()=>({...structuredClone(s),camera:structuredClone(view),physics:world.audit()}),status:()=>({phase:s.phase}),nextReference:()=>policy.next(),human:{hit:(x,y)=>renderer.hit(x,y),controlPoint:id=>renderer.controlPoint(id,view),setCamera(v){view={...view,...v};},world},destroy(){renderer.destroy();world.destroy();}};
}
