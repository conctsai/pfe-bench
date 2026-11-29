import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';
import {HAY_FRONT} from './hay-geometry.js';
import {createHayWorld} from './hay-world.js';
import {makeHayRenderer} from './hay-render.js';
import {createHayPolicy} from './hay-reference.js';
import {PHASOR_FRONT} from './phasor-geometry.js';
import {createPhasorWorld} from './phasor-world.js';
import {makePhasorRenderer} from './phasor-render.js';
import {createPhasorPolicy} from './phasor-reference.js';
import {STANDARD_FRONT} from './standard-geometry.js';
import {createStandardWorld} from './standard-world.js';
import {makeStandardRenderer} from './standard-render.js';
import {createStandardPolicy} from './standard-reference.js';

export function createACInductanceTask(options) {
 options={...options,renderSize:options?.renderSize??[1280,720]};
 if (options?.config?.task === 'ac-inductance' && options.config.instrument?.design === 'standard-inductor') {
  return createBenchTask(options, {createWorld:createStandardWorld, makeRenderer:makeStandardRenderer,
   createPolicy:createStandardPolicy, front:STANDARD_FRONT});
 }
 if (options?.config?.task === 'ac-inductance' && options.config.instrument?.design === 'phasor-impedance') {
  return createBenchTask(options, {createWorld:createPhasorWorld, makeRenderer:makePhasorRenderer,
   createPolicy:createPhasorPolicy, front:PHASOR_FRONT});
 }
 if (options?.config?.instrument?.variant === 'hay-bridge') {
  return createBenchTask(options, {createWorld:createHayWorld, makeRenderer:makeHayRenderer,
   createPolicy:createHayPolicy, front:HAY_FRONT});
 }
 return createBenchTask(options, {createWorld, makeRenderer, createPolicy, front:FRONT});
}
