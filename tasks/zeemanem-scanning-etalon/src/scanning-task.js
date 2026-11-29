import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './scanning-geometry.js';
import {createScanningWorld} from './scanning-world.js';
import {makeScanningRenderer} from './scanning-render.js';
import {createScanningPolicy} from './scanning-reference.js';
export function createScanningTask(options){
 return createBenchTask({...options,renderSize:options.renderSize??[2560,1440]},
  {createWorld:createScanningWorld,makeRenderer:makeScanningRenderer,createPolicy:createScanningPolicy,front:FRONT});
}
