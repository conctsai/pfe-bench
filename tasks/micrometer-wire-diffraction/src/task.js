import {createBenchTask} from '../shared/bench-task.js';
import {createDiffractionWorld} from './diffraction-world.js';
import {makeDiffractionRenderer,FRONT as DIFFRACTION_FRONT} from './diffraction-render.js';
import {createDiffractionPolicy} from './diffraction-reference.js';
import {createMicrometerWorld} from './world.js';
import {makeMicrometerRenderer,FRONT} from './render.js';
import {look,cameraDelta} from '../shared/stage.js';
import {createMicrometerPolicy} from './reference.js';
export async function createMicrometerTask({config,canvas,renderSize,world:existingWorld=null,rendererFactory=makeMicrometerRenderer}){
 if(config.task==='micrometer'&&config.instrument?.design==='wire-diffraction')
  return createBenchTask({config,canvas,renderSize},{createWorld:createDiffractionWorld,makeRenderer:makeDiffractionRenderer,
   // Deliberately ignore the shared factory's unrestricted world.read argument.
   // The author policy receives only visibility-checked, printed native digits.
   createPolicy:(state,renderer,view)=>createDiffractionPolicy(state,renderer,view,fields=>renderer.readNative(fields)),front:DIFFRACTION_FRONT});
 const world=existingWorld??await createMicrometerWorld(config),s=world.state,renderer=rendererFactory(canvas,s,renderSize);let view=structuredClone(FRONT),queued=null;
 function render(){renderer.render(view);}
 function act(a){
  if(s.phase!=='active')throw Error('Session ended');s.action_index++;let target=null;
  if(['pick','press','turn'].includes(a.action)){target=renderer.hit(a.x,a.y,a.action)?.id??null;s.clicks.push({step:s.action_index,action:a.action,target});}
  if(['look','front'].includes(a.action))view=look(view,a,renderer,FRONT);else if(a.action==='pick')world.pick(target);else if(a.action==='move')world.move(cameraDelta(view,a));else if(a.action==='rotate')world.rotate(a);else if(a.action==='release')world.release();else if(a.action==='press')world.press(target);else if(a.action==='turn')world.turn(target,a.turns);else if(a.action==='wait')world.advance(a.seconds);else if(a.action==='answer')world.answer(a);
 }
 const policy=createMicrometerPolicy(s,renderer,()=>view,world.reading);render();
 const snapshot=()=>({...structuredClone(s),camera:structuredClone(view),physics:world.audit()});
 return {submit(a){queued=structuredClone(a);},advance(){if(queued){act(queued);queued=null;}},render,snapshot,status:()=>({phase:s.phase}),nextReference:()=>policy.next(),human:{hit:(x,y)=>renderer.hit(x,y),controlPoint:id=>renderer.controlPoint(id,view),setCamera(v){view={...view,...v};},world},destroy(){renderer.destroy();world.destroy();}};
}
