import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';
import {createConstantCurrentWorld} from './constant-current-world.js';
import {makeConstantCurrentRenderer} from './constant-current-render.js';
import {createConstantCurrentPolicy} from './constant-current-reference.js';
import {CC_FRONT} from './constant-current-geometry.js';

export function createRCTransientTask(options) {
 options = {...options, renderSize: options.renderSize ?? [1280, 720]};
 if (options.config.task === 'rc-transient' && options.config.instrument?.design === 'constant-current') {
  return createBenchTask(options, {
   createWorld: createConstantCurrentWorld, makeRenderer: makeConstantCurrentRenderer,
   createPolicy: createConstantCurrentPolicy, front: CC_FRONT,
  });
 }
 return createBenchTask(options, {createWorld, makeRenderer, createPolicy, front:FRONT});
}
