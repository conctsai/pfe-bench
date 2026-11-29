import {createBenchTask} from '../shared/bench-task.js';
import {frontFor} from './geometry.js';
import {createCapillaryWorld} from './world.js';
import {makeCapillaryRenderer} from './render.js';
import {createCapillaryPolicy} from './reference.js';

export function createCapillaryTensionTask(options) {
 return createBenchTask(options, {
  createWorld: createCapillaryWorld,
  makeRenderer: makeCapillaryRenderer,
  createPolicy: createCapillaryPolicy,
  front: frontFor(options.config.instrument?.form ?? 'meter-stick'),
 });
}
