import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';

import {createConjugateWorld} from './conjugate-world.js';
import {makeConjugateRenderer} from './conjugate-render.js';
import {createConjugatePolicy} from './conjugate-reference.js';
import {CONJUGATE_FRONT} from './conjugate-geometry.js';

export function createFresnelBiprismTask(options) {
 if (options?.config?.instrument?.variant === 'conjugate-images') {
  return createBenchTask(options, {
   createWorld:createConjugateWorld, makeRenderer:makeConjugateRenderer,
   createPolicy:createConjugatePolicy, front:CONJUGATE_FRONT
  });
 }
 return createBenchTask(options, {createWorld, makeRenderer, createPolicy, front:FRONT});
}
