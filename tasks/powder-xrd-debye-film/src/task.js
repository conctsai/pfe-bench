import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';
import {FILM_FRONT} from './debye-geometry.js';
import {createFilmWorld} from './debye-world.js';
import {makeFilmRenderer} from './debye-render.js';
import {createFilmPolicy} from './debye-reference.js';

export function createExperimentTask(options) {
 if (options.config.instrument?.variant === 'debye-film') {
  return createBenchTask(options, {createWorld: createFilmWorld, makeRenderer: makeFilmRenderer,
   createPolicy: createFilmPolicy, front: FILM_FRONT});
 }
 return createBenchTask(options, {createWorld, makeRenderer, createPolicy, front:FRONT});
}
