import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './design-geometry.js';
import {createDesignWorld} from './design-world.js';
import {makeDesignRenderer} from './design-render.js';
import {createDesignPolicy} from './design-reference.js';
export function createTransientTask(options) {
 return createBenchTask(options,{createWorld:createDesignWorld,makeRenderer:makeDesignRenderer,createPolicy:createDesignPolicy,front:FRONT});
}
