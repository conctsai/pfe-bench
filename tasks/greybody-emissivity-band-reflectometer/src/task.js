import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';
import {BAND_FRONT} from './band-geometry.js';
import {createBandWorld} from './band-world.js';
import {makeBandRenderer} from './band-render.js';
import {createBandPolicy} from './band-reference.js';

export function createExperimentTask(options) {
 if (options.config?.task === 'greybody-emissivity'
  && options.config.instrument?.design === 'band-reflectometer') {
  return createBenchTask(options, {createWorld:createBandWorld, makeRenderer:makeBandRenderer,
   createPolicy:createBandPolicy, front:BAND_FRONT});
 }
 return createBenchTask(options, {createWorld, makeRenderer, createPolicy, front:FRONT});
}
