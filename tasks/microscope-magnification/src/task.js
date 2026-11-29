import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';

export function createMicroscopeMagnificationTask(options) {
 return createBenchTask(options, {createWorld, makeRenderer, createPolicy, front:FRONT});
}
