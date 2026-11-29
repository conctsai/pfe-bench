import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';
import {DESIGN_FRONT} from './design-geometry.js';
import {createDesignWorld} from './design-world.js';
import {makeDesignRenderer} from './design-render.js';
import {createDesignPolicy} from './design-reference.js';

export function createMeterConversionTask(options) {
 const config = options.config;
 if (config?.task === 'meter-conversion' &&
     (config.instrument?.design === 'half-deflection' || config.instrument?.design === 'equal-current')) {
  return createBenchTask(options, {createWorld:createDesignWorld,
   makeRenderer:makeDesignRenderer, createPolicy:createDesignPolicy, front:DESIGN_FRONT});
 }
 return createBenchTask(options, {createWorld, makeRenderer, createPolicy, front:FRONT});
}
