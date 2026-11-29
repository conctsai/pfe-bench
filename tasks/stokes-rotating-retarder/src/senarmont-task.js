import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './senarmont-geometry.js';
import {createSenarmontWorld} from './senarmont-world.js';
import {makeSenarmontRenderer} from './senarmont-render.js';
import {createSenarmontReference} from './senarmont-reference.js';

export function createSenarmontTask(options){
 return createBenchTask(options,{createWorld:createSenarmontWorld,
  makeRenderer:makeSenarmontRenderer,createPolicy:createSenarmontReference,front:FRONT});
}
