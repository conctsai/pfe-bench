import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';
import {RD_FRONT} from './ring-down-geometry.js';
import {createRingDownWorld} from './ring-down-world.js';
import {makeRingDownRenderer} from './ring-down-render.js';
import {createRingDownPolicy} from './ring-down-reference.js';

export function createExperimentTask(options) {
 if(options.config?.task==='fabry-perot-finesse'&&options.config.instrument?.design==='ring-down')
  return createBenchTask(options, {createWorld:createRingDownWorld, makeRenderer:makeRingDownRenderer, createPolicy:createRingDownPolicy, front:RD_FRONT});
 return createBenchTask(options, {createWorld, makeRenderer, createPolicy, front:FRONT});
}
