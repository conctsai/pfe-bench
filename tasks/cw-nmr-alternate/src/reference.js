import {nearest, referenceTools} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {magnetView, meterView, radioView} from './render.js';
import {createDispersionPolicy} from './dispersion-reference.js';

export function refinedExtremum(rows, index, polarity) {
 const y = rows[index].signal * polarity, left = rows[index - 1], right = rows[index + 1];
 if (!left || !right) throw Error('Resonance extremum is not bracketed');
 const a = left.signal * polarity, b = right.signal * polarity, denominator = a - 2 * y + b;
 return denominator < 0 ? rows[index].f + (right.f - left.f) / 4 * (a - b) / denominator : rows[index].f;
}

export function createPolicy(state, renderer, view, readDisplay) {
 if (readDisplay().variant === 'dispersion') return createDispersionPolicy(state, renderer, view, readDisplay);
 const {camera, summary, note, front, turnTo, wait} = referenceTools(state, renderer, view);
 const read = () => readDisplay(); // exactly the printed 0.1 mT / kHz / 0.01 mV values
 const photo = pose => camera.lookAt(pose.target, pose.horizontal, pose.vertical, pose.zoom);
 const frequency = value => turnTo('frequency', value, () => read().frequencyMHz, G.frequencyPitch);
 function* reading(f) {
  yield* frequency(f);
  const r = read(), row = {f: r.frequencyMHz, B: r.fieldT, signal: r.signalMV};
  summary.readings.push(row);
  return row;
 }
 function* hallTarget(target) {
  // Feedback from the Hall display, not a hidden uniform field or dial position.
  yield wait(1.6);
  for (let n = 0; n < 5; n++) {
   const difference = target - read().fieldT;
   if (Math.abs(difference) < .000051) return;
   yield camera.hit('field', 'turn', difference / G.fieldPitch);
   yield wait(1.6);
  }
  throw Error('Hall target was not reached with the calibrated field control');
 }
 function* resonance(target, chapter) {
  yield front();
  yield* hallTarget(target);
  const B = read().fieldT;
  // Each operating point gets its OWN full native-range search. A one-point
  // ratio would be a biased prediction when a fixed local field is present.
  let largest = {f: 3, signal: 0};
  for (let f = G.frequencyMin; f <= G.frequencyMax; f += .25) {
   const row = yield* reading(f);
   if (Math.abs(row.signal) > Math.abs(largest.signal)) largest = row;
  }
  yield* frequency(largest.f);
  if (chapter === 'resonance-a') {
   note('sweep', '扫频后的明显响应：同时观察 Hall 场、检测信号和射频频率读数');
   yield photo(meterView());
   yield front();
  }
  const rows = [];
  for (let i = -32; i <= 32; i++) {
   const f = nearest(largest.f + i * .02, .001);
   if (f >= G.frequencyMin && f <= G.frequencyMax) rows.push(yield* reading(f));
  }
  const max = rows.reduce((best, row, i) => row.signal > rows[best].signal ? i : best, 0);
  if (rows[max].signal < 1) throw Error('No resolved resonance');
  let f0 = refinedExtremum(rows, max, 1);
  if (read().variant === 'dispersion') {
   const min = rows.reduce((best, row, i) => row.signal < rows[best].signal ? i : best, 0);
   if (rows[min].signal > -1) throw Error('Both dispersion extrema were not resolved');
   if (chapter === 'resonance-a') {
    yield* frequency(rows[min].f);
    note('negative', '色散检测器的负信号一侧，以及同时显示的 Hall 场与射频频率');
    yield photo(meterView());
    yield front();
   }
   f0 = (f0 + refinedExtremum(rows, min, -1)) / 2;
  }
  // Tune back and record the actual kHz indication, rather than reporting an
  // unshown sub-digit oscillator setting as the resonance measurement.
  yield* frequency(nearest(f0, .001));
  const pair = {kind: 'resonance', B, f0: read().frequencyMHz};
  summary.readings.push(pair);
  note(chapter, (read().variant === 'dispersion' ? '色散信号中心' : '吸收信号峰位') +
   '：Hall 场 ' + B.toFixed(4) + ' T，射频 ' + pair.f0.toFixed(3) + ' MHz');
  yield photo(meterView());
  return pair;
 }
 function* actions() {
  note('overview', '连续波共振装置：电磁铁、检测器与射频振荡器的初始状态', false);
  if (!read().power) yield camera.hit('power', 'press');
  note('magnet', '磁极间隙中的射频线圈、样品架与偏离样品的 Hall 探头');
  yield photo(magnetView());
  yield front();
  note('radio', '射频振荡器的频率显示与校准调谐旋钮');
  yield photo(radioView());
  const a = yield* resonance(.33, 'resonance-a');
  const b = yield* resonance(.43, 'resonance-b');
  const gamma = (b.f0 - a.f0) / (b.B - a.B);
  summary.counterfactual = {kind: 'one-field Hall ratio', f: a.f0, B: a.B, gamma: a.f0 / a.B};
  summary.controls = {
   positive: {gamma, expectedSuccess: true},
   wrong: {gamma: gamma * 1.1, expectedSuccess: false},
   nearWrong: {gamma: gamma * 1.025, expectedSuccess: false},
  };
  note('result', '最终的 Hall 场、检测信号和射频读数；已提交以 MHz/T 表示的测量结果', true, 5.5);
  yield {action: 'answer', gamma};
 }
 const iterator = actions();
 return {next: () => iterator.next().value ?? null};
}
