import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './design-geometry.js';
import {createRotatingWorld} from './design-world.js';
import {makeRotatingRenderer} from './design-render.js';
import {createRotatingReference} from './design-reference.js';
import {createNativeReadings} from './design-native.js';

// This is the policy constructor installed in the actual factory and tested
// below the same boundary. Raw model readings belong to the renderer only.
export function createRotatingPolicy(state,renderer,view,readModel){
 const visibleControls={controlPoint:(id,v)=>renderer.controlPoint(id,v)};
 const annotations={
  get action_index(){return state.action_index;},
  set referenceSummary(value){state.referenceSummary=value;},
 };
 return createRotatingReference(annotations,visibleControls,view,
  createNativeReadings(readModel,view,renderer));
}

export function createRotatingRetarderTask(options) {
 return createBenchTask(options,{createWorld:createRotatingWorld,
  makeRenderer:makeRotatingRenderer,createPolicy:createRotatingPolicy,front:FRONT});
}
