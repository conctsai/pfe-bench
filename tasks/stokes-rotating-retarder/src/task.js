import {createRotatingRetarderTask} from './design-task.js';
import {createSenarmontTask} from './senarmont-task.js';
import {createWaveplateWorld} from './world.js';
import {makeWaveplateRenderer,FRONT} from './render.js';
import {look,cameraDelta} from '../shared/stage.js';
import {createWaveplateReference} from './reference.js';
import {createStokesReference} from '../stokes/reference.js';
export async function createWaveplateTask({config,canvas,renderSize}){if(config.task==='stokes'&&config.instrument?.design==='rotating-retarder')return createRotatingRetarderTask({config,canvas,renderSize});if(config.task==='waveplate'&&config.instrument?.design==='senarmont')return createSenarmontTask({config,canvas,renderSize});const world=await createWaveplateWorld(config),s=world.state,renderer=makeWaveplateRenderer(canvas,s,world,renderSize?{renderSize}:undefined);let view=structuredClone(FRONT),queued=null;
 const render=()=>renderer.render(view);
 function act(a){if(s.phase!=='active')throw Error('Session ended');s.action_index++;let target=null;if(['pick','press','turn'].includes(a.action)){target=renderer.hit(a.x,a.y,a.action)?.id??null;s.clicks.push({step:s.action_index,action:a.action,target});}
 if(a.action==='look'||a.action==='front')view=look(view,a,renderer,FRONT);else if(a.action==='pick')world.pick(target);else if(a.action==='move')world.move(cameraDelta(view,a));else if(a.action==='rotate')world.rotate(a);else if(a.action==='release')world.release();else if(a.action==='turn'&&!s.held)world.turn(target,a.turns);else if(a.action==='press'&&!s.held)world.press(target);else if(a.action==='wait')world.advance(a.seconds);else if(a.action==='answer')world.answer(a);}
 const reference=s.task==='stokes'?createStokesReference:createWaveplateReference;
 const policy=reference(s,world,renderer,()=>view);render();return {submit(a){queued=structuredClone(a);},advance(){if(queued){act(queued);queued=null;}},render,snapshot(){const o=world.optical();return {...structuredClone(s),camera:structuredClone(view),readings:world.reading(),measurement:{power:o.power,blocked:o.blocked,plateFraction:o.plateFraction},physics:world.audit()};},status:()=>({phase:s.phase}),nextReference:()=>policy.next(),human:{hit:(x,y)=>renderer.hit(x,y),controlPoint:id=>renderer.controlPoint(id,view),setCamera(v){view={...view,...v};},world},destroy(){renderer.destroy();world.destroy();}};}
