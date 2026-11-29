import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';
import {FRONT as SUBSTITUTION_FRONT} from './substitution-geometry.js';
import {createSubstitutionWorld} from './substitution-world.js';
import {makeSubstitutionRenderer} from './substitution-render.js';
import {createSubstitutionPolicy} from './substitution-reference.js';

export function createExperimentTask(options) {
 if(options.config.task==='modulated-light-speed' && options.config.instrument?.design==='delay-substitution') {
  return createBenchTask(options,{createWorld:createSubstitutionWorld,makeRenderer:makeSubstitutionRenderer,
   createPolicy:createSubstitutionPolicy,front:SUBSTITUTION_FRONT});
 }
 return createBenchTask(options, {createWorld, makeRenderer, createPolicy, front:FRONT});
}
