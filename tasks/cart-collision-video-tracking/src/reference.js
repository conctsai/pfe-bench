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
  note('overview','用光电门测量两滑块碰撞前后的速度',false);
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
  note('position','将第二辆滑块放在两道光电门之间');
  yield {action:'release'};
  if (state.launch.compressionMM < 55) yield camera.hit('spring','turn',6.2);
  yield camera.hit('reset','press');
  yield camera.hit('launch','press');
  note('impact','接触时两滑块交换冲量，轻车回弹');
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
  note('readout','读入射与回弹速度，光电门计时款用挡光片宽度除以时间');
  const timer = CLOSEUPS.timer;
  yield camera.lookAt(timer.target,timer.horizontal,timer.vertical,timer.zoom);
  note('result','分离相对速度 '+(vB-vA).toFixed(3)+' m/s，接近相对速度 '+uA.toFixed(3)+' m/s，恢复系数 '+e.toFixed(3),true,5.5);
  yield {action:'answer',e};
 }
 const iterator = actions();
 return {next:()=>iterator.next().value??null};
}
