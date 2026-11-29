import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';
import {PERIOD_FRONT} from './period-geometry.js';
import {createPeriodWorld} from './period-world.js';
import {makePeriodRenderer} from './period-render.js';
import {createPeriodPolicy} from './period-reference.js';

export function createExperimentTask(options) {
 options={...options,renderSize:options.renderSize??[1280,720]};
 if (options.config?.instrument?.variant === 'needle-period') {
  return createBenchTask(options, {createWorld:createPeriodWorld, makeRenderer:makePeriodRenderer,
   createPolicy:createPeriodPolicy, front:PERIOD_FRONT});
 }
 return createBenchTask(options, {createWorld, makeRenderer, createPolicy, front:FRONT});
}
