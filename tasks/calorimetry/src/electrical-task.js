import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './electrical-geometry.js';
import {createElectricalWorld} from './electrical-world.js';
import {makeElectricalRenderer} from './electrical-render.js';
import {createElectricalPolicy} from './electrical-reference.js';

export function createElectricalTask(options) {
 let world;
 return createBenchTask(options,{
  front:FRONT,
  createWorld:config=>(world=createElectricalWorld(config)),
  makeRenderer:(...args)=>({...makeElectricalRenderer(...args),audit:()=>world.audit()}),
  createPolicy:createElectricalPolicy,
 });
}
