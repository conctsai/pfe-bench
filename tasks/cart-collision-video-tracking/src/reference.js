import {referenceCamera} from '../shared/bench-reference.js';
import {geometries as G} from './geometry.js';
import {CLOSEUPS} from './render.js';

export function createPolicy(state, renderer, view, read) {
 const camera = referenceCamera(renderer, view);
 const summary = {chapters: [], readings: []};
 state.referenceSummary = summary;
 const note = (name,caption,after=true,duration=3.5) =>
  summary.chapters.push({name,caption,step:state.action_index+Number(after),duration});
 const move = right => ({action:'move',right,down:0,lift:0,frame:'world'});
 function* actions() {
  note('overview','Measuring the velocities of two sliders before and after collision using a photoelectric gate',false);
  const a = state.carts[0];
  if (a.x !== G.launcher.seatCenterX) {
   yield camera.hit('cart-a','pick');
   while (a.x > G.launcher.seatCenterX) yield move(Math.max(-250,G.launcher.seatCenterX-a.x));
   yield {action:'release'};
  }
  yield camera.hit('cart-b','pick');
  while (Math.abs(state.carts[1].x-42) > .0001) {
   yield move(Math.max(-250,Math.min(250,42-state.carts[1].x)));
  }
  note('position','Place the second slider between the two photoelectric gates.');
  yield {action:'release'};
  if (state.launch.compressionMM < 55) yield camera.hit('spring','turn',6.2);
  yield camera.hit('reset','press');
  yield camera.hit('launch','press');
  note('impact','During contact, the two sliders exchange impulses, resulting in a light rebound.');
  yield {action:'wait',seconds:.8};
  yield {action:'wait',seconds:1.7};
  for (let i=0;i<3;i++) {
   const [left,right]=read().gates;
   if (left.records.length>=2 && right.records.length>=1) break;
   yield {action:'wait',seconds:1};
  }
  const data = read();
  const speed = record => record.unit === 'm/s' ? record.value : record.direction * data.flagWidthMM / Math.abs(record.value);
  const [left,right] = data.gates.map(gate=>gate.records);
  if (left.length < 2 || right.length < 1) throw Error('Reference optical gates have insufficient completed intervals');
  const uA = speed(left[0]), vA = speed(left[1]), vB = speed(right[0]);
  const e = (vB-vA)/uA;
  summary.readings.push({uA,vA,vB});
  note('readout','Determine the incident and rebound speeds, and calculate the time using the width of the light-blocking plate divided by the time.');
  const timer = CLOSEUPS.timer;
  yield camera.lookAt(timer.target,timer.horizontal,timer.vertical,timer.zoom);
  note('result','Relative separation speed = '+(vB-vA).toFixed(3)+' m/s, relative approach speed = '+uA.toFixed(3)+' m/s, coefficient of restitution = '+e.toFixed(3),true,5.5);
  yield {action:'answer',e};
 }
 const iterator = actions();
 return {next:()=>iterator.next().value??null};
}
