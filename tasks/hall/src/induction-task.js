import {createBenchTask} from '../shared/bench-task.js';
import {createInductionWorld} from './induction-world.js';
import {makeInductionRenderer,FRONT} from './induction-render.js';
import {createInductionPolicy} from './induction-reference.js';
export function createInductionTask(options) {
 return createBenchTask(options,{createWorld:createInductionWorld,makeRenderer:makeInductionRenderer,
  createPolicy:createInductionPolicy,front:FRONT});
}
