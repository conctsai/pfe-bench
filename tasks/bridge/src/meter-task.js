import {look} from '../shared/stage.js';
import {createMeterWorld} from './meter-world.js';
import {makeMeterRenderer} from './meter-render.js';
import {createMeterPolicy} from './meter-reference.js';
import {METER_FRONT} from './meter-geometry.js';

// Equivalent to createBenchTask, with the bridge's existing measurement and
// cumulative penetration fields retained for the independent standard recorder.
export function createMeterBridgeTask({config,canvas,renderSize=[2560,1440],world:existingWorld=null,rendererFactory=makeMeterRenderer}) {
 const world=existingWorld??createMeterWorld(config),s=world.state;
 const renderer=rendererFactory(canvas,s,renderSize,world.read);
 let view=structuredClone(METER_FRONT),queued=null,maxPenetration=0;
 function physicsAudit(){
  const a={...world.audit(),...renderer.audit()};
  maxPenetration=Math.max(maxPenetration,a.max_penetration,a.max_recorded_penetration??0);
  return {...a,max_recorded_penetration:maxPenetration};
 }
 function render(){renderer.render(view);physicsAudit();}
 function act(a){
  if(s.phase!=='active')throw Error('Session ended');s.action_index++;
  let target=null;
  if(['pick','press','turn'].includes(a.action)){
   target=renderer.hit(a.x,a.y,a.action)?.id??null;
   s.clicks.push({step:s.action_index,action:a.action,target});
  }
  if(a.action==='look'||a.action==='front')view=look(view,a,renderer,METER_FRONT);
  else if(a.action==='turn')world.turn(target,a.turns);
  else if(a.action==='press')world.press(target);
  else if(a.action==='wait')world.advance(a.seconds);
  else if(a.action==='answer')world.answer(a);
  // The fixed cases and rail-constrained carriage are not free pick/move bodies.
 }
 const policy=createMeterPolicy(s,renderer,()=>view,world.read);render();
 return {
  submit(a){queued=structuredClone(a);},advance(){if(queued){const a=queued;queued=null;act(a);}},render,
  snapshot:()=>({...structuredClone(s),camera:structuredClone(view),measurement:world.read(),
   physics:physicsAudit()}),
  status:()=>({phase:s.phase}),nextReference:()=>policy.next(),
  reopenForOperator(){const previous=structuredClone(s.result);s.result=null;s.phase='active';return {result:previous};},
  human:{world,hit:(x,y)=>renderer.hit(x,y),controlPoint:id=>renderer.controlPoint(id,view),setCamera(v){view={...view,...v};}},
  destroy(){renderer.destroy();world.destroy();},
 };
}
