import {referenceCamera} from '../shared/bench-reference.js';
import {DIM, layout} from './geometry.js';

export function createThermalPolicy(state, renderer, view, read) {
 const camera = referenceCamera(renderer, view);
 const p = layout(state.sample.referenceLengthMm);
 const result = {chapters: [], readings: []};
 state.referenceSummary = result;
 const note = (name, caption, after = true, duration = 3.5) => {
  result.chapters.push({name, caption, duration, step: state.action_index + Number(after)});
 };
 const front = () => ({action: 'front'});
 const gauge = () => camera.lookAt(p.gaugeFace, 0, 1, 10.3);
 const thermometer = () => camera.lookAt(p.thermometerFace, 0, 84, 11);
 const plate = [DIM.anchorX + 103, 85, 31.04];
 function* actions() {
  note('overview', '测量固体试样的线膨胀系数', false);
  note('length', '读取试样的标定长度 ' + read().L0mm + ' mm');
  yield camera.lookAt(plate, 0, 76, 11);
  yield front();
  note('contact', '量杆右端与弹簧测头接触，伸长时推动测头');
  yield camera.lookAt([p.referenceEndX + 2, DIM.sampleY - 1, DIM.sampleZ], 0, 12, 14);
  yield front();
  if (state.controls.power) yield camera.hit('power', 'press');
  if (Math.abs(read().temperatureC - read().referenceC) > .1 ||
   Math.abs(state.sample.actualLengthMm - state.sample.referenceLengthMm) > .001) {
   for (let i = 0; i < 35; i++) yield {action: 'wait', seconds: 30};
  }
  const cold = read();
  const places = state.instrument === 'mechanical' ? 2 : 3;
  result.readings.push(cold);
  note('cold-temperature', '冷态温度 ' + cold.temperatureC.toFixed(1) + ' °C');
  yield thermometer();
  yield front();
  note('cold-length', '冷态位移表读数 ' + cold.gaugeMm.toFixed(places) + ' mm');
  yield gauge();
  yield front();
  yield camera.hit('target', 'turn', DIM.targetTravelTurns);
  note('heating', '接通加热，量杆伸长推动接触式测头');
  yield camera.hit('power', 'press');
  for (let i = 0; i < 22; i++) yield {action: 'wait', seconds: 30};
  const hot = read();
  result.readings.push(hot);
  note('hot-temperature', '热态温度 ' + hot.temperatureC.toFixed(1) + ' °C');
  yield thermometer();
  yield front();
  note('hot-length', '热态位移表读数 ' + hot.gaugeMm.toFixed(places) + ' mm');
  yield gauge();
  const alpha = 1e6 * (hot.gaugeMm - cold.gaugeMm) / (hot.L0mm * (hot.temperatureC - cold.temperatureC));
  note('result', '用位移差除以标定长度和温差，线膨胀系数为 ' + alpha.toFixed(2) + ' × 10^-6/K', true, 5.5);
  yield {action: 'answer', alpha};
 }
 const iterator = actions();
 return {next: () => iterator.next().value ?? null};
}
