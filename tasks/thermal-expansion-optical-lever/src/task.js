import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createThermalWorld} from './world.js';
import {makeThermalRenderer} from './render.js';
import {createThermalPolicy} from './reference.js';
import {OPTICAL_FRONT} from './optical-geometry.js';
import {createOpticalWorld} from './optical-world.js';
import {makeOpticalRenderer} from './optical-render.js';
import {createOpticalPolicy} from './optical-reference.js';

export function createThermalExpansionTask(options) {
 if (options.config?.instrument?.variant === 'optical-lever') {
  return createBenchTask(options, {
   createWorld: createOpticalWorld,
   makeRenderer: makeOpticalRenderer,
   createPolicy: createOpticalPolicy,
   front: OPTICAL_FRONT,
  });
 }
 return createBenchTask(options, {
  createWorld: createThermalWorld,
  makeRenderer: makeThermalRenderer,
  createPolicy: createThermalPolicy,
  front: FRONT,
 });
}
