import {createWorld} from './world.js';
import {makeOpticsRenderer} from './render.js';
import {FRONT,look,cameraDelta} from '../shared/stage.js';
import {spotMetrics} from './physics.js';
import {detectorReading} from './polarization-meter.js';
import {createOpticsPolicy} from './reference.js';
import {createConcavePolicy} from './concave-reference.js';
import {createReturnPolicy} from '../autocollimation/reference.js';
import {RETURN_VIEW} from '../autocollimation/geometry.js';
import {isImagingTask} from './geometry.js';
import {createDesignedLensTask} from './lens-task.js';
import {makeDesignRenderer} from './lens-render.js';
import {createBesselPolicy} from './bessel-reference.js';
import {lensPolicyState} from './lens-policy-access.js';
export async function createOpticsTask({config,canvas,world:existingWorld=null,rendererFactory=makeOpticsRenderer,renderSize}){
 if((config.task??'lens')==='lens'&&config.instrument?.design!==undefined)return createDesignedLensTask({config,canvas,world:existingWorld,rendererFactory:rendererFactory===makeOpticsRenderer?makeDesignRenderer:rendererFactory,renderSize});
 const world=existingWorld??await createWorld(config),s=world.state,renderer=rendererFactory(canvas,s,{renderSize});const home=s.task==='autocollimation'?RETURN_VIEW:FRONT;let view=structuredClone(home),queued=null;
 function render(){renderer.render(view);}
 function act(a){
  if(s.phase!=='active')throw Error('Session ended');s.action_index++;
  let target=null;
  if(['pick','turn','press'].includes(a.action)){target=renderer.hit(a.x,a.y,a.action)?.id??null;s.clicks.push({step:s.action_index,action:a.action,target});}
  if(a.action==='look'||a.action==='front')view=look(view,a,renderer,home);
  else if(a.action==='pick')s.held=target;
  else if(a.action==='release')s.held=null;
  else if(a.action==='move'&&s.held)world.slide(s.held,cameraDelta(view,a)[0]);
  else if(a.action==='turn'&&!s.held)world.turn(target,a.turns);
  else if(a.action==='press'&&!s.held)world.press(target);
  else if(a.action==='wait')s.time+=a.seconds;
  else if(a.action==='answer')world.answer(a);
  world.sample();
 }
 function snapshot(){return {...structuredClone(s),camera:structuredClone(view),physics:{max_penetration:world.audit(),max_recorded_penetration:s.maxPenetration},measurement:s.task==='autocollimation'?renderer.screenReading('return'):isImagingTask(s)?spotMetrics(s):detectorReading(s)};}
 const policyFactory=s.task==='lens'?createBesselPolicy:s.task==='autocollimation'?createReturnPolicy:s.task==='concave-lens'?createConcavePolicy:createOpticsPolicy;
 const policy=policyFactory(s.task==='lens'?lensPolicyState(s):s,renderer,()=>view);
 render();
 return {submit(a){queued=structuredClone(a);},advance(){if(queued){act(queued);queued=null;}},render,snapshot,status:()=>({phase:s.phase}),nextReference:()=>policy.next(),
  human:{hit:(x,y)=>renderer.hit(x,y),controlPoint:id=>renderer.controlPoint(id,view),setCamera(v){view={...view,...v};},world},
  destroy(){renderer.destroy();world.destroy();}};
}
