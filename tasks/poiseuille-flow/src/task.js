import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';
import {EFFLUX_FRONT} from './efflux-geometry.js';
import {createEffluxWorld} from './efflux-world.js';
import {makeEffluxRenderer} from './efflux-render.js';
import {createEffluxPolicy} from './efflux-reference.js';

import {AIR_FRONT} from './air-geometry.js';
import {createAirWorld} from './air-world.js';
import {makeAirRenderer} from './air-render.js';
import {createAirPolicy} from './air-reference.js';

export function createExperimentTask(options) {
 if(options.config?.task==='poiseuille-flow'&&options.config?.instrument?.design==='trapped-air') {
  return createBenchTask(options, {createWorld:createAirWorld, makeRenderer:makeAirRenderer,
   createPolicy:createAirPolicy, front:AIR_FRONT});
 }
 if(options.config?.instrument?.variant==='gravity-efflux') {
  return createBenchTask(options, {createWorld:createEffluxWorld, makeRenderer:makeEffluxRenderer,
   createPolicy:createEffluxPolicy, front:EFFLUX_FRONT});
 }
 return createBenchTask(options, {createWorld, makeRenderer, createPolicy, front:FRONT});
}
