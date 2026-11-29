import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';

export function createMicrowaveBraggTask(options) {
 return createBenchTask({...options, renderSize: options?.renderSize ?? [1280,720]},
  {createWorld, makeRenderer, createPolicy, front:FRONT});
}
