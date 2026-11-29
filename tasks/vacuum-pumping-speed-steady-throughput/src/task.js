import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';

import {createThroughputWorld} from './throughput-world.js';
import {makeThroughputRenderer} from './throughput-render.js';
import {createThroughputPolicy} from './throughput-reference.js';
import {THROUGHPUT_FRONT} from './throughput-geometry.js';

export function createExperimentTask(options) {
 const configured={...options,renderSize:options.renderSize??[1280,720]};
 // The new apparatus is selected ONLY here, for this task and exact selector.
 // Legacy world, policy, geometry and all variant validation remain in place.
 if(options.config.task==='vacuum-pumping-speed' && options.config.instrument?.design==='steady-throughput')
  return createBenchTask(configured,{createWorld:createThroughputWorld,makeRenderer:makeThroughputRenderer,
   createPolicy:createThroughputPolicy,front:THROUGHPUT_FRONT});
 return createBenchTask(configured, {createWorld, makeRenderer, createPolicy, front:FRONT});
}
