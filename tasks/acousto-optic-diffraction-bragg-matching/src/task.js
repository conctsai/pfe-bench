import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';

import {BRAGG_FRONT} from './bragg-geometry.js';
import {createBraggWorld} from './bragg-world.js';
import {makeBraggRenderer} from './bragg-render.js';
import {createBraggPolicy} from './bragg-reference.js';

import {TRANSIT_FRONT} from './transit-geometry.js';
import {createTransitWorld} from './transit-world.js';
import {makeTransitRenderer} from './transit-render.js';
import {createTransitPolicy} from './transit-reference.js';

export function createExperimentTask(options) {
 if(options.config?.task==='acousto-optic-diffraction' &&
    options.config.instrument?.design==='acoustic-transit') {
  return createBenchTask({...options,renderSize:options.renderSize??[2560,1440]}, {
   createWorld:createTransitWorld,makeRenderer:makeTransitRenderer,
   createPolicy:createTransitPolicy,front:TRANSIT_FRONT});
 }
 if(options.config?.task==='acousto-optic-diffraction' &&
    options.config.instrument?.design==='bragg-matching') {
  return createBenchTask({...options,renderSize:options.renderSize??[2560,1440]}, {
   createWorld:createBraggWorld,makeRenderer:makeBraggRenderer,
   createPolicy:createBraggPolicy,front:BRAGG_FRONT});
 }
 return createBenchTask(options, {createWorld, makeRenderer, createPolicy, front:FRONT});
}
