import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';
import {createSweepWorld} from './field-sweep-world.js';
import {makeSweepRenderer} from './field-sweep-render.js';
import {createSweepPolicy} from './field-sweep-reference.js';
import {SWEEP_FRONT} from './field-sweep-geometry.js';

// Apparatus selection is confined to this task factory. Unspecified designs,
// legacy variants and invalid selectors still follow the unchanged legacy path.
export function createCwNmrTask(options) {
 options={...options,renderSize:options.renderSize??[1280,720]};
 if (options.config?.task === 'cw-nmr' && options.config.instrument?.design === 'field-sweep')
  return createBenchTask(options, {
   createWorld:createSweepWorld, makeRenderer:makeSweepRenderer,
   createPolicy:createSweepPolicy, front:SWEEP_FRONT
  });
 return createBenchTask(options, {createWorld, makeRenderer, createPolicy, front:FRONT});
}
