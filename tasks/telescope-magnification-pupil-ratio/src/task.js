import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';

import {PUPIL_FRONT} from './pupil-geometry.js';
import {createPupilWorld} from './pupil-world.js';
import {makePupilRenderer} from './pupil-render.js';
import {createPupilPolicy} from './pupil-reference.js';

import {CONJUGATE_FRONT} from './conjugate-geometry.js';
import {createConjugateWorld} from './conjugate-world.js';
import {makeConjugateRenderer} from './conjugate-render.js';
import {createConjugatePolicy} from './conjugate-reference.js';

export function createTelescopeMagnificationTask(options) {
 if (options.config?.task === 'telescope-magnification' && options.config?.instrument?.design === 'conjugate-foci') {
  return createBenchTask(options, {createWorld:createConjugateWorld,
   makeRenderer:makeConjugateRenderer, createPolicy:createConjugatePolicy, front:CONJUGATE_FRONT});
 }
 if (options.config?.instrument?.variant === 'pupil-ratio') {
  return createBenchTask(options, {createWorld:createPupilWorld,
   makeRenderer:makePupilRenderer, createPolicy:createPupilPolicy, front:PUPIL_FRONT});
 }
 return createBenchTask(options, {createWorld, makeRenderer, createPolicy, front:FRONT});
}
