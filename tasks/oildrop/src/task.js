import {createOildropWorld} from './world.js';
import {makeOildropRenderer,FRONT} from './render.js';
import {createOildropPolicy} from './reference.js';
import {createDesignWorld} from './design-world.js';
import {makeDesignRenderer,DESIGN_FRONT} from './design-render.js';
import {createDesignPolicy} from './design-reference.js';
import {REVERSAL,SUSPENSION} from './design-physics.js';
import {look,cameraDelta} from '../shared/stage.js';

// The sole setup selector. All unspecified/legacy instruments still enter the
// original world and policy; an unknown design is rejected by their validator.
export async function createOildropTask({config,canvas,renderSize=[2560,1440]}){
 const selector=config.task==='oildrop'?config.instrument?.design:null;
 const apparatus=selector==='field-reversal'?REVERSAL:selector==='suspension'?SUSPENSION:null;
 const world=apparatus?await createDesignWorld(config,apparatus):await createOildropWorld(config),s=world.state;
 const renderer=apparatus?makeDesignRenderer(canvas,s,renderSize,world.read):makeOildropRenderer(canvas,s,renderSize);
 const front=apparatus?DESIGN_FRONT:FRONT;let view=structuredClone(front),queued=null;
 function act(a){
  if(s.phase!=='active')throw Error('Session ended');s.action_index++;let target=null;
  if(['pick','press','turn'].includes(a.action)){target=renderer.hit(a.x,a.y,a.action)?.id??null;s.clicks.push({step:s.action_index,action:a.action,target});}
  if(['look','front'].includes(a.action))view=look(view,a,renderer,front);
  else if(a.action==='pick')world.pick(target);else if(a.action==='move')world.move(cameraDelta(view,a));
  else if(a.action==='rotate')world.rotate(a);else if(a.action==='release')world.release();
  else if(a.action==='press')world.press(target);else if(a.action==='turn')world.turn(target,a.turns);
  else if(a.action==='wait')world.advance(a.seconds);else if(a.action==='answer')world.answer(a);
 }
 const policy=apparatus?createDesignPolicy(s,renderer,()=>view,world.read):createOildropPolicy(s,renderer,()=>view,world);renderer.render(view);
 return {
  submit(a){queued=structuredClone(a);},advance(){if(queued){act(queued);queued=null;}},render(){renderer.render(view);},
  // New-design author reports live only in referenceSummary, never among
  // physical snapshot fields. Preserve the legacy instrument snapshot contract.
  snapshot:()=>({...structuredClone(s),camera:structuredClone(view),physics:{...world.audit(),clicks:structuredClone(s.clicks)},...(apparatus?{}:{referenceMeasurements:policy.report()})}),
  status:()=>({phase:s.phase}),nextReference:()=>policy.next(),
  reopenForOperator(){const previous=structuredClone(s.result);s.result=null;s.phase='active';return {result:previous};},
  human:{hit:(x,y)=>renderer.hit(x,y),controlPoint:id=>renderer.controlPoint(id,view),setCamera(v){view={...view,...v};},world,microscopeCanvas:renderer.microscopeCanvas},
  destroy(){renderer.destroy();world.destroy();},
 };
}
