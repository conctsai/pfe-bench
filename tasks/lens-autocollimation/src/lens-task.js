// This is the only new task boundary. Task name and public action schema remain
// `lens`; neither the shared factories nor the adjacent vertex-distance task
// acquire a design option or a changed scoring contract.
import {createDesignWorld} from './lens-world.js';
import {makeDesignRenderer} from './lens-render.js';
import {createDesignPolicy} from './lens-reference.js';
import {lensPolicyState} from './lens-policy-access.js';
import {FRONT,look,cameraDelta} from '../shared/stage.js';

export async function createDesignedLensTask({config,canvas,world:existingWorld=null,rendererFactory=makeDesignRenderer,renderSize}){
 const world=existingWorld??await createDesignWorld(config),s=world.state;
 const renderer=rendererFactory(canvas,s,{renderSize},world.observer);
 let view=structuredClone(FRONT),queued=null;
 function render(){renderer.render(view);}
 function act(a){
  if(s.phase!=='active')throw Error('Session ended');
  s.action_index++;let target=null;
  if(['pick','turn','press'].includes(a.action)){target=renderer.hit(a.x,a.y,a.action)?.id??null;s.clicks.push({step:s.action_index,action:a.action,target});}
  if(a.action==='look'||a.action==='front')view=look(view,a,renderer,FRONT);
  else if(a.action==='pick')s.held=target;
  else if(a.action==='release')s.held=null;
  else if(a.action==='move'&&s.held)world.slide(s.held,cameraDelta(view,a)[0]);
  else if(a.action==='turn'&&!s.held)world.turn(target,a.turns);
  else if(a.action==='press'&&!s.held)world.press(target);
  else if(a.action==='wait')s.time+=a.seconds;
  else if(a.action==='answer')world.answer(a);
  world.sample();
 }
 const policy=createDesignPolicy(lensPolicyState(s),renderer,()=>view);render();
 return {submit(a){queued=structuredClone(a);},advance(){if(queued){act(queued);queued=null;}},render,
  snapshot:()=>({...structuredClone(s),camera:structuredClone(view),physics:{max_penetration:world.audit(),max_recorded_penetration:s.maxPenetration},measurement:renderer.screenReading()}),
  status:()=>({phase:s.phase}),nextReference:()=>policy.next(),
  human:{hit:(x,y)=>renderer.hit(x,y),controlPoint:id=>renderer.controlPoint(id,view),setCamera(v){view={...view,...v};},world},
  destroy(){renderer.destroy();world.destroy();}};
}
