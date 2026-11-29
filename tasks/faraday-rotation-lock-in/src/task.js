import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';
import {LOCKIN_FRONT} from './lockin-geometry.js';
import {createLockinWorld} from './lockin-world.js';
import {makeLockinRenderer} from './lockin-render.js';
import {createLockinPolicy} from './lockin-reference.js';

export function createExperimentTask(options) {
 if(options.config?.instrument?.variant==='lock-in') {
  return createBenchTask(options, {createWorld:createLockinWorld, makeRenderer:makeLockinRenderer,
   createPolicy:createLockinPolicy, front:LOCKIN_FRONT});
 }
 return createBenchTask(options, {createWorld, makeRenderer, createPolicy, front:FRONT});
}
