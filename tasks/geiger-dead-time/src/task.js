import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';
import {COUPLED_FRONT} from './coupled-geometry.js';

export function createExperimentTask(options) {
 return createBenchTask({...options,renderSize:options.renderSize??[1280,720]}, {createWorld, makeRenderer, createPolicy,
  front:options.config?.instrument?.design==='activated-geometry'?COUPLED_FRONT:FRONT});
}
