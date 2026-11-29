import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './design-geometry.js';
import {createRotatingWorld} from './design-world.js';
import {makeRotatingRenderer} from './design-render.js';
import {createRotatingReference} from './design-reference.js';

export function createRotatingRetarderTask(options) {
 return createBenchTask(options,{createWorld:createRotatingWorld,
  makeRenderer:makeRotatingRenderer,createPolicy:createRotatingReference,front:FRONT});
}
