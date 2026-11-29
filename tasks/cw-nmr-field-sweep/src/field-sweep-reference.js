import {referenceTools, nearest} from '../shared/bench-metrology.js';
import {KNOBS, sweepMagnetView, sweepDriverView, sweepMeterView, sweepScopeView} from './field-sweep-geometry.js';

// Curve analysis of the actually plotted, quantized ADC record only. Both
// manual time cursors are subsequently moved by ordinary public ray-hit turns.
export function tracePeaks(capture) {
 if (!capture || capture.samples.length < 10) return null;
 const source=capture.samples,n=source.length-1;
 const rows=source.map((p,i)=>({...p,signalMV:[-1,0,1].reduce((v,j)=>v+source[(i+j+n)%n].signalMV,0)/3}));
 const low = Math.min(...rows.map(p => p.signalMV)), high = Math.max(...rows.map(p => p.signalMV));
 const span = high - low;
 const fieldSpan = Math.max(...rows.map(p => p.fieldT)) - Math.min(...rows.map(p => p.fieldT));
 const peaks = {};
 for (let i = 0; i < n; i++) {
  const a = rows[(i + n - 1) % n], p = rows[i], b = rows[(i + 1) % n];
  if (p.signalMV < a.signalMV || p.signalMV <= b.signalMV) continue;
  const slope = b.fieldT - a.fieldT;
  if (Math.abs(slope) < fieldSpan * Math.PI / n * .32) continue;
  const direction = slope > 0 ? 'up' : 'down';
  const curvature = a.signalMV - 2 * p.signalMV + b.signalMV;
  const dx = curvature < 0 ? Math.max(-.5, Math.min(.5, .5 * (a.signalMV - b.signalMV) / curvature)) : 0;
  const fraction = ((i + dx) / n + 1) % 1;
  if (!peaks[direction] || p.signalMV > peaks[direction].signalMV)
   peaks[direction] = {fraction, signalMV: p.signalMV};
 }
 if (span < 8 || !peaks.up || !peaks.down) return null;
 if (Math.min(peaks.up.signalMV, peaks.down.signalMV) < low + .52 * span) return null;
 return {...peaks, span};
}
const meanHall = cap => cap.samples.slice(0, -1).reduce((sum, p) => sum + p.fieldT, 0) / (cap.samples.length - 1);

export function createSweepPolicy(state, renderer, view, readDisplay) {
 const {camera, summary, note, front, turnTo, wait} = referenceTools(state, renderer, view);
 const read = () => readDisplay();
 const photo = pose => camera.lookAt(pose.target, pose.horizontal, pose.vertical, pose.zoom);
 // Setpoints are used ONLY to operate the calibrated controls, never as the
 // measurement field in the answer. Every measured B below comes from Hall.
 const set = (id, value) => {
  if (!id.startsWith('cursor')) return turnTo(id, value, () => read()[KNOBS[id].key], KNOBS[id].pitch);
  const key = id === 'cursorA' ? 'A' : 'B', period = read().scope.capture.periodS;
  const target = Number((value * period).toFixed(4)) / period;
  return turnTo(id, target, () => read().cursors[key].seconds / period, KNOBS[id].pitch);
 };
 function* holdAndRead(name, caption) {
  yield front();
  if (read().scope.running) yield camera.hit('hold', 'press');
  const r0 = read(), record = r0.scope.capture, peaks = tracePeaks(record);
  if (r0.scope.settingsChanged || !peaks) throw Error('A fresh record must bracket both directed crossings');
  yield* set('cursorA', peaks.up.fraction);
  yield* set('cursorB', peaks.down.fraction);
  const r = read(), A = r.cursors.A, B = r.cursors.B;
  const pair = {kind: name.startsWith('fs-pair-') ? 'crossings' : 'locating-crossings', f: record.frequencyMHz, fieldUpT: A.fieldT, fieldDownT: B.fieldT,
   timeUpS: A.seconds, timeDownS: B.seconds, signalUpMV: A.signalMV, signalDownMV: B.signalMV,
   B: (A.fieldT + B.fieldT) / 2};
  summary.readings.push(pair);
  note(name, caption + '；记录的射频为 ' + pair.f.toFixed(3) + ' MHz，下方显示两处 Hall 游标读数');
  yield photo(sweepMeterView());
  return pair;
 }
 function* settledCapture() {
  if (!read().scope.running) yield camera.hit('hold', 'press');
  yield wait(2); yield wait(2);
  yield photo(sweepScopeView());
  for (let i = 0; i < 16; i++) yield wait(.125);
 }
 function* operatingPoint(dcCommand, suffix, previous = null) {
  yield front();
  yield* set('field', dcCommand);
  yield* set('rate', 1);
  if (!read().scope.running) yield camera.hit('hold', 'press');
  let found = false;
  // Independently bracket BOTH records. No f/B extrapolation of the first
  // resonance is trusted; local fields can move the second crossing outside it.
  const start = previous ? Math.max(3, Math.min(26, Math.floor(previous.f * 4) / 4)) : 3;
  const candidates = [];
  for(let f=start; f<=26; f+=.25)candidates.push(f);
  // If the previous observed crossing does not guide this condition, scan the rest too.
  for(let f=3; f<start; f+=.25)candidates.push(f);
  for (const f of candidates) {
   yield* set('frequency', f);
   yield wait(2);
   const r = read(), cap = r.scope.capture;
   const fresh = !!cap && !r.scope.settingsChanged && cap.frequencyMHz === r.frequencyMHz;
   const peaks = fresh ? tracePeaks(cap) : null;
   const values = fresh ? cap.samples.map(p => p.signalMV) : [0];
   summary.readings.push({kind: 'rf-bracket', point: suffix, f: r.frequencyMHz,
    spanMV: nearest(Math.max(...values) - Math.min(...values), .01), complete: fresh, twoCrossings: !!peaks});
   if (peaks) { found = true; break; }
  }
  if (!found) throw Error('No two-crossing record in the native RF range');
  note('fs-search-' + suffix, '同步 Hall 场与交流桥信号波形：可分辨的两次共振穿越');
  yield photo(sweepScopeView());
  const bracket = yield* holdAndRead('fs-locate-' + suffix, '手动双游标位于两处交流桥信号峰');
  const r = read();
  // Center by a measured DIFFERENCE from the Hall waveform mean. In particular
  // the Hall reading is not substituted for the uniform DC command.
  const correction = bracket.B - meanHall(r.scope.capture);
  yield front();
  yield* set('field', nearest(r.setFieldT + correction, .00001));
  yield* set('rate', .5);
  yield* settledCapture();
  return yield* holdAndRead('fs-pair-' + suffix, '降低速率、居中后的完整扫场记录');
 }
 function* actions() {
  note('fs-overview', '交流扫场装置：射频、扫场驱动器与示波器的初始状态', false);
  note('fs-coils', '同轴扫场线圈、横向射频线圈、样品架与 Hall 探头');
  yield photo(sweepMagnetView());
  yield front();
  yield* set('amplitude', 3.2);
  yield* set('rate', 1);
  if (!read().power) yield camera.hit('power', 'press');
  if (!read().sweep) yield camera.hit('sweep', 'press');
  note('fs-drive', '正弦扫场驱动器与随时间变化的电流表');
  yield photo(sweepDriverView());
  for (let i = 0; i < 8; i++) yield wait(.125);
  const a = yield* operatingPoint(.32, 'a');
  note('fs-dc-change', '保留第一组记录，回到装置全景与控制面板');
  yield front();
  const b = yield* operatingPoint(.43, 'b', a);
  const gamma = (b.f - a.f) / (b.B - a.B);
  summary.counterfactual = {kind: 'one-field Hall ratio', f: a.f, B: a.B, gamma: a.f / a.B};
  summary.controls = {
   positive: {gamma, expectedSuccess: true},
   wrong: {gamma: gamma * 1.1, expectedSuccess: false},
   nearWrong: {gamma: gamma * 1.025, expectedSuccess: false},
  };
  note('fs-result', '最终保留的射频与 Hall 双游标读数；已提交以 MHz/T 表示的测量结果', true, 5.5);
  yield {action: 'answer', gamma};
 }
 const iterator = actions();
 return {next: () => iterator.next().value ?? null};
}
