import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';

import {CH_FRONT} from './constant-head-geometry.js';
import {createConstantHeadWorld} from './constant-head-world.js';
import {makeConstantHeadRenderer} from './constant-head-render.js';
import {createConstantHeadPolicy} from './constant-head-reference.js';

export function createExperimentTask(options) {
 if(options?.config?.instrument?.variant==='constant-head') {
  return createBenchTask(options, {createWorld:createConstantHeadWorld,makeRenderer:makeConstantHeadRenderer,
   createPolicy:createConstantHeadPolicy,front:CH_FRONT});
 }
 // world.read is a renderer input, never the falling-head reference's reader.
 // The facade exposes only fields painted legibly in the last public frame.
 const publicPolicy=(state,renderer,view)=>createPolicy(state,renderer,view,renderer.readVisible);
 return createBenchTask(options, {createWorld, makeRenderer, createPolicy:publicPolicy, front:FRONT});
}
