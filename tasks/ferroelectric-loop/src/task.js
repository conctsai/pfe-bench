import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';

import {createCurrentWorld} from './current-world.js';
import {makeCurrentRenderer} from './current-render.js';
import {createCurrentPolicy} from './current-reference.js';
import {CURRENT_FRONT} from './current-geometry.js';

export function createExperimentTask(options) {
 if(options.config?.instrument?.variant==='current-integration') {
  return createBenchTask(options, {createWorld:createCurrentWorld, makeRenderer:makeCurrentRenderer,
   createPolicy:createCurrentPolicy, front:CURRENT_FRONT});
 }
 return createBenchTask(options, {createWorld, makeRenderer, createPolicy, front:FRONT});
}
