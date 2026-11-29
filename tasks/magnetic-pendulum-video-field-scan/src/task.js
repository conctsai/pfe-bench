import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';
import {VIDEO_FRONT} from './video-geometry.js';
import {createVideoWorld} from './video-world.js';
import {makeVideoRenderer} from './video-render.js';
import {createVideoPolicy} from './video-reference.js';

export function createExperimentTask(options) {
 if(options.config?.task==='magnetic-pendulum' && options.config?.instrument?.design==='video-field-scan') {
  return createBenchTask({...options,renderSize:options.renderSize??[2560,1440]}, {
   createWorld:createVideoWorld,makeRenderer:makeVideoRenderer,createPolicy:createVideoPolicy,front:VIDEO_FRONT
  });
 }
 return createBenchTask(options, {createWorld, makeRenderer, createPolicy, front:FRONT});
}
