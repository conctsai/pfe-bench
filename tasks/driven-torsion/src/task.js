import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';
import {createVisibleReader} from './reading-facade.js';

export function createExperimentTask(options) {
 // Do not hand the shared adapter's unrestricted world.read to this policy.
 // Renderer retains model access; reference measurements use the local facade.
 const visiblePolicy=(state,renderer,view,readInstrument)=>createPolicy(state,renderer,view,
  createVisibleReader(state,renderer,view,readInstrument,options.renderSize));
 return createBenchTask(options, {createWorld, makeRenderer, createPolicy:visiblePolicy, front:FRONT});
}
