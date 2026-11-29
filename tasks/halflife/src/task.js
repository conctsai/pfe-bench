import {createHalflifeWorld} from './world.js';
import {makeRadioactivityRenderer,FRONT} from './radioactivity-render.js';
import {look,cameraDelta} from '../shared/stage.js';
import {createHalflifePolicy} from './reference.js';
export async function createHalflifeTask({config,canvas}){
 const world=await createHalflifeWorld(config),s=world.state;let renderer=makeRadioactivityRenderer(canvas,s,{task:'halflife'}),view=structuredClone(FRONT),queued=null;
 function render(){renderer.render(view);}
 function act(a){if(s.phase!=='active')throw Error('Session ended');s.action_index++;let id=null;if(['pick','press','turn'].includes(a.action)){id=renderer.hit(a.x,a.y,a.action)?.id??null;s.clicks.push({step:s.action_index,action:a.action,target:id});}
  if(['look','front'].includes(a.action))view=look(view,a,renderer,FRONT);else if(a.action==='pick')world.pick(id);else if(a.action==='move')world.move(cameraDelta(view,a));else if(a.action==='rotate')world.rotate(a);else if(a.action==='release')world.release();else if(a.action==='turn')world.turn(id,a.turns);else if(a.action==='press')world.press(id);else if(a.action==='wait')world.advance(a.seconds);else if(a.action==='answer')world.answer(a);
 }
 const policy=createHalflifePolicy(s,()=>renderer,()=>view);render();return{submit(a){queued=structuredClone(a);},advance(){if(queued){act(queued);queued=null;}},render,snapshot:()=>({...structuredClone(s),camera:structuredClone(view),physics:world.audit()}),status:()=>({phase:s.phase}),nextReference:()=>policy.next(),human:{hit:(x,y)=>renderer.hit(x,y),controlPoint:id=>renderer.controlPoint(id,view),setCamera(v){view={...view,...v};},setInstrument(counter){if(!['digital','mechanical'].includes(counter))throw Error('Invalid counter form');s.instrument={counter,timer:counter==='mechanical'?'analog':'digital'};renderer.destroy();renderer=makeRadioactivityRenderer(canvas,s,{task:'halflife'});render();},world},destroy(){renderer.destroy();world.destroy();}};
}
