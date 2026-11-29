import {createSoundWorld} from './world.js';
import {makeSoundRenderer,FRONT} from './render.js';
import {createSoundPolicy} from './reference.js';
import {look} from '../shared/stage.js';
import {createTransientTask} from './design-task.js';
export async function createSoundTask({config,canvas,renderSize}){
 if(config.task==='sound'&&['tube-echo','pulse-transit'].includes(config.instrument?.design))return createTransientTask({config,canvas,renderSize});
 const world=createSoundWorld(config),s=world.state,renderer=makeSoundRenderer(canvas,s,world,renderSize);let view=structuredClone(FRONT),queued=null;
 function act(a){if(s.phase!=='active')throw Error('Session ended');s.action_index++;let id=null;if(['turn','press','pick'].includes(a.action)){id=renderer.hit(a.x,a.y,a.action)?.id??null;s.clicks.push({step:s.action_index,action:a.action,target:id});}if(['look','front'].includes(a.action))view=look(view,a,renderer,FRONT);else if(a.action==='turn')world.turn(id,a.turns);else if(a.action==='press')world.press(id);else if(a.action==='wait')world.advance(a.seconds);else if(a.action==='answer')world.answer(a);}
 function render(){renderer.render(view);}const policy=createSoundPolicy(s,renderer,()=>view,world);render();
 function snapshot(){const {geometryHistory,...rest}=s,g=geometryHistory.at(-1);return {...structuredClone(rest),camera:structuredClone(view),physics:world.audit(),propagation:{centerDistance:g.R,aperturePaths:g.paths.length,minDelay:g.minDelay,maxDelay:g.maxDelay},reading:world.reading()};}
 return {submit(a){queued=structuredClone(a);},advance(){if(queued){act(queued);queued=null;}},render,snapshot,status:()=>({phase:s.phase}),nextReference:()=>policy.next(),human:{hit:(x,y)=>renderer.hit(x,y),controlPoint:id=>renderer.controlPoint(id,view),setCamera(v){view={...view,...v};},world},destroy(){renderer.destroy();world.destroy();}};
}
