import {createBenchTask} from '../shared/bench-task.js';
import {G,FRONT} from './ratio-geometry.js';
import {createRatioWorld} from './ratio-world.js';
import {makeRatioRenderer} from './ratio-render.js';
import {createRatioPolicy} from './ratio-reference.js';

export function createTwoLaserRatioTask(options) {
 if(options.config.task!=='michelson'||options.config.instrument?.design!==G.design)throw Error('Wrong ratio task selector');
 return createBenchTask(options,{createWorld:createRatioWorld,makeRenderer:makeRatioRenderer,createPolicy:createRatioPolicy,front:FRONT});
}
