import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';

// The shared wrapper's full world.read is deliberately NOT forwarded. It is
// needed internally by the renderer, but is not a visibility-safe reference API.
function visiblePolicy(state,renderer,view) {
 const context={variant:state.variant};
 Object.defineProperties(context,{
  action_index:{get:()=>state.action_index},
  referenceSummary:{get:()=>state.referenceSummary,set:value=>{state.referenceSummary=value;}}
 });
 Object.freeze(context);
 return createPolicy(context,renderer,view,renderer.readings);
}

export function createExperimentTask(options) {
 return createBenchTask(options, {createWorld, makeRenderer, createPolicy:visiblePolicy, front:FRONT});
}
