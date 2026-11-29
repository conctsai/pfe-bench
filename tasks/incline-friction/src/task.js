import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';
import {createForceWorld} from './force-world.js';
import {makeForceRenderer} from './force-render.js';
import {createForcePolicy} from './force-reference.js';
import {forceFront,fallingFront} from './traction-geometry.js';
import {createFallingWorld} from './falling-world.js';
import {makeFallingRenderer} from './falling-render.js';
import {createFallingPolicy} from './falling-reference.js';

export function createExperimentTask(options) {
 const settings={...options,renderSize:options.renderSize??[2560,1440]};
 if(options.config.task==='incline-friction'&&options.config.instrument?.design==='horizontal-force')
  return createBenchTask(settings,{createWorld:createForceWorld,makeRenderer:makeForceRenderer,
   createPolicy:createForcePolicy,front:forceFront});
 if(options.config.task==='incline-friction'&&options.config.instrument?.design==='falling-weight')
  return createBenchTask(settings,{createWorld:createFallingWorld,makeRenderer:makeFallingRenderer,
   createPolicy:createFallingPolicy,front:fallingFront});
 return createBenchTask(settings, {createWorld, makeRenderer, createPolicy, front:FRONT});
}
