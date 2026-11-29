import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';
import {RUCHARDT_FRONT} from './ruchardt-geometry.js';
import {createRuchardtWorld} from './ruchardt-world.js';
import {makeRuchardtRenderer} from './ruchardt-render.js';
import {createRuchardtPolicy} from './ruchardt-reference.js';

export function createGasAdiabaticTask(options) {
 if (options.config.instrument?.variant === 'ruchardt') {
  let world;
  return createBenchTask(options, {
   createWorld:config=>(world=createRuchardtWorld(config)),
   makeRenderer:(...args)=>makeRuchardtRenderer(...args,world.plotTrace),
   createPolicy:createRuchardtPolicy, front:RUCHARDT_FRONT
  });
 }
 return createBenchTask(options, {createWorld, makeRenderer, createPolicy, front:FRONT});
}
