import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';

import {createElasticWorld} from './elastic-world.js';
import {makeElasticRenderer,makeTipRenderer} from './protocol-render.js';
import {createTipWorld} from './tip-world.js';
import {createTipPolicy} from './tip-reference.js';
import {createElasticPolicy} from './protocol-reference.js';
import {PROTOCOL_FRONT} from './protocol-geometry.js';

export function createExperimentTask(options) {
 if(options.config?.task==='flexural-modulus' && options.config?.instrument?.design==='elastic-clamp')
  return createBenchTask(options, {createWorld:createElasticWorld,makeRenderer:makeElasticRenderer,
   createPolicy:createElasticPolicy,front:PROTOCOL_FRONT});
 if(options.config?.task==='flexural-modulus' && options.config?.instrument?.design==='tip-mass')
  return createBenchTask(options, {createWorld:createTipWorld,makeRenderer:makeTipRenderer,
   createPolicy:createTipPolicy,front:PROTOCOL_FRONT});
 return createBenchTask(options, {createWorld, makeRenderer, createPolicy, front:FRONT});
}
