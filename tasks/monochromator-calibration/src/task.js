import {createBenchTask} from '../shared/bench-task.js';
import {FRONT} from './geometry.js';
import {createWorld} from './world.js';
import {makeRenderer} from './render.js';
import {createPolicy} from './reference.js';

export function createMonochromatorCalibrationTask(options) {
 // The shared harness's operator snapshot is deliberately NOT handed to the
 // reference. Only a requested, currently visible renderer channel is readable.
 const policy = (state, renderer, view) =>
  createPolicy(state, renderer, view, channel => renderer.readNative(channel));
 return createBenchTask(options, {createWorld, makeRenderer, createPolicy:policy, front:FRONT});
}
