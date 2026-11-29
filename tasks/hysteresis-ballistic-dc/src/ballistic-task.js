import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './ballistic-geometry.js';
import {createDCWorld} from './ballistic-world.js';
import {makeDCRenderer} from './ballistic-render.js';
import {createDCPolicy} from './ballistic-reference.js';

export function createBallisticDCTask(options){
 return createBenchTask(options,{createWorld:createDCWorld,makeRenderer:makeDCRenderer,
  createPolicy:createDCPolicy,front:FRONT});
}
