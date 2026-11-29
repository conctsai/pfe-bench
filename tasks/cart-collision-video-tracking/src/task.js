import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';
import {createVideoWorld} from './video-world.js';
import {makeVideoRenderer} from './video-render.js';
import {createVideoPolicy} from './video-reference.js';
import {VIDEO_FRONT} from './video-geometry.js';

export function createCartCollisionTask(options) {
 if (options.config.instrument?.variant === 'video-tracking') {
  return createBenchTask(options, {
   createWorld:createVideoWorld, makeRenderer:makeVideoRenderer,
   createPolicy:createVideoPolicy, front:VIDEO_FRONT,
  });
 }
 return createBenchTask(options,{createWorld,makeRenderer,createPolicy,front:FRONT});
}
