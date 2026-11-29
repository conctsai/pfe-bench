import {referenceCamera} from '../shared/bench-reference.js';
import {G} from './geometry.js';

export function createCapillaryPolicy(state, renderer, view, read) {
 const camera = referenceCamera(renderer, view);
 const result = {chapters: [], readings: []};
 state.referenceSummary = result;
 const note = (name, caption, after = true, duration = 3.5) => {
  result.chapters.push({name, caption, duration, step: state.action_index + Number(after)});
 };
 const front = () => ({action: 'front'});
 const optical = state.form === 'optical-reticle';
 const scaleX = optical ? G.tube.x[0] - 7 : G.scale.stick.x;
 const round = x => {
  const step = optical ? .1 : .5;
  return Math.round(x / step) * step;
 };
 const showScale = z => camera.lookAt([scaleX, -8.03, z], 0, 0, optical ? 27 : 17);
 function* actions() {
  note('overview', '用毛细管上升法测量样品液体的表面张力', false);
  note('density', '读取容器铭牌上的液体密度 ' + state.environment.densityKgM3 + ' kg/m³');
  yield camera.lookAt([3, -47, 21.04], 0, 78, 10);
  yield front();
  while (state.rackMM > 0) {
   noteIfFirst();
   yield camera.hit('rack', 'turn', -G.rack.maxTurnsPerAction);
  }
  function noteIfFirst() {
   if (!result.chapters.some(c => c.name === 'immerse')) note('immerse', '转动升降旋钮，使毛细管下端浸入液体');
  }
  for (let i = 0; i < 16; i++) yield {action: 'wait', seconds: 20};
  const observed = read();
  const radius = observed.printed.boreRadiiMM[0];
  const bath = round(observed.reservoir.coordinateMM);
  const meniscus = round(observed.tubes[0].meniscus.coordinateMM);
  const height = meniscus - bath;
  const sigma = observed.printed.densityKgM3 * observed.printed.gravityMS2 * radius * height / 2000;
  result.readings.push({radiusMM: radius, bathMM: bath, meniscusMM: meniscus});
  note('bore', '读取第一支毛细管的内半径 ' + radius.toFixed(3) + ' mm');
  yield camera.lookAt([G.tube.x[0], -14, 184], 0, 0, 13);
  yield front();
  note('bath', '槽内液面刻度 ' + bath.toFixed(1) + ' mm');
  yield showScale(state.surfaceMM);
  yield front();
  note('meniscus', '毛细管内液面刻度 ' + meniscus.toFixed(1) + ' mm');
  yield showScale(observed.tubes[0].meniscus.coordinateMM + observed.scale.zeroZMM);
  note('result', '液面高差 ' + height.toFixed(1) + ' mm，计算得表面张力 ' + sigma.toFixed(2) + ' mN/m', true, 5.5);
  yield {action: 'answer', sigma};
 }
 const iterator = actions();
 return {next: () => iterator.next().value ?? null};
}
