import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';
import {TDR_FRONT} from './tdr-geometry.js';
import {createTdrWorld} from './tdr-world.js';
import {makeTdrRenderer} from './tdr-render.js';
import {createTdrPolicy} from './tdr-reference.js';

export function createExperimentTask(options) {
 // No defaults or legacy/sibling selectors are redirected to the new setup.
 if(options.config?.task==='dielectric-relaxation' && options.config.instrument?.design==='time-domain-reflection') {
  return createBenchTask({...options,renderSize:options.renderSize??[1280,720]}, {
   createWorld:createTdrWorld,makeRenderer:makeTdrRenderer,createPolicy:createTdrPolicy,front:TDR_FRONT
  });
 }
 return createBenchTask(options, {createWorld, makeRenderer, createPolicy, front:FRONT});
}
