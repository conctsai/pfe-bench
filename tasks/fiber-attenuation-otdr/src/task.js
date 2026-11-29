import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';
import {OTDR_FRONT} from './otdr-geometry.js';
import {createOtdrWorld} from './otdr-world.js';
import {makeOtdrRenderer} from './otdr-render.js';
import {createOtdrPolicy} from './otdr-reference.js';

export function createExperimentTask(options) {
 options={...options,renderSize:options.renderSize??[1280,720]};
 if(options.config?.instrument?.variant==='otdr') {
  return createBenchTask(options, {createWorld:createOtdrWorld,makeRenderer:makeOtdrRenderer,
   createPolicy:createOtdrPolicy,front:OTDR_FRONT});
 }
 return createBenchTask(options, {createWorld, makeRenderer, createPolicy, front:FRONT});
}
