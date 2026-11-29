import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';

export function createExperimentTask(options) {
 return createBenchTask({renderSize:[1280,720],...options}, {createWorld, makeRenderer, createPolicy, front:FRONT});
}
