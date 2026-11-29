import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';

import {createScatteringWorld} from './light-scattering-world.js';
import {makeScatteringRenderer} from './light-scattering-render.js';
import {createScatteringPolicy} from './light-scattering-reference.js';
import {SCATTERING_FRONT} from './light-scattering-geometry.js';

export function createExperimentTask(options) {
 if(options.config?.task==='brownian-diffusion' && options.config?.instrument?.design==='light-scattering')
  return createBenchTask(options, {createWorld:createScatteringWorld, makeRenderer:makeScatteringRenderer,
   createPolicy:createScatteringPolicy, front:SCATTERING_FRONT});
 return createBenchTask(options, {createWorld, makeRenderer, createPolicy, front:FRONT});
}
