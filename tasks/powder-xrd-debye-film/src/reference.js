import {referenceTools} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {screenView, controlsView, ringView, constantsView} from './render.js';

// Uses only screen pixels, numerical cursor readouts, and engraved constants.
// No access to the specimen, zero error, physical arm angle or raw trace memory.
export function createPolicy(state, renderer, view, readDisplay) {
 const {camera, summary, note, turnTo, front, wait} = referenceTools(state, renderer, view);
 const read = () => readDisplay();
 const set = (id, value) => turnTo(id, value,
  () => id === 'cursor' ? (read().cursor?.index ?? 0) : id === 'dwell' ? read().dwellIndex : read()[id],
  id === 'cursor' ? G.cursorPitch : id === 'zero' ? G.zeroPitch : id === 'dwell' ? G.dwellPitch : G.rangePitch);
 function* photo(name, caption, pose = screenView(state)) {
  yield front(); note(name, caption);
  yield camera.lookAt(pose.target, pose.horizontal, pose.vertical, pose.zoom);
 }
 function* finishScan() {
  for (let i = 0; read().running; i++) {
   if (i === 16) throw Error('Scan did not finish within its physical acquisition time');
   yield wait(120);
  }
 }
 function peaksOnScreen() {
  const g = read().graph;
  if (!g) throw Error('No observed diffraction pattern');
  const angles = []; let group = [];
  const finish = () => {
   if (!group.length) return;
   const weight = group.reduce((s, i) => s + g.heights[i], 0);
   const pixel = group.reduce((s, i) => s + i * g.heights[i], 0) / weight;
   angles.push(g.start + pixel / (G.graphWidth - 1) * (g.end - g.start)); group = [];
  };
  for (let i = 0; i < g.heights.length; i++) {
   if ((g.heights[i] ?? 0) > 12) group.push(i); else finish();
  }
  finish(); return angles;
 }
 function* centerPeak(approximateAngle) {
  const g = read().graph, index = Math.round((approximateAngle - g.start) / .04);
  const points = []; let weighted = 0, weight = 0;
  for (let i = index - 4; i <= index + 4; i++) {
   yield* set('cursor', i);
   const c = read().cursor;
   if (!c || c.index !== i) throw Error('Cursor did not reach the observed channel');
   points.push({...c});
   // Background is read from the quiet portion of the same displayed pattern.
   const backgroundPixel = g.heights.filter(x => x !== null).sort((a, b) => a - b)[Math.floor(g.heights.filter(x => x !== null).length / 2)];
   const background = backgroundPixel / G.graphHeight * g.yMax;
   const signal = Math.max(0, c.cps - background);
   weighted += c.angle * signal; weight += signal;
  }
  if (weight <= 0) throw Error('No measured peak at cursor');
  const center = weighted / weight;
  yield* set('cursor', Math.round((center - g.start) / .04));
  const result = {sample: g.sample, center, points}; summary.readings.push(result); return result;
 }
 function* actions() {
  note('仪器总览', '用硅标样校准角度零位，再由多个粉末衍射峰测量立方晶格常数。', false);
  yield* photo('测角机构', '固定铜靶光源、双毛细管换样器与绕样品转动的计数探测器；防护罩为教学剖视。', ringView(state));
  yield* photo('参考常数', '读取铭牌上的波长、硅标样峰位及面心立方晶体的指标序列。', constantsView(state));
  yield front();
  if (!read().power) yield camera.hit('power', 'press');
  if (read().sample !== 'Si') yield camera.hit('sample', 'press');
  yield* set('zero', 0); yield* set('dwell', 1);
  yield* set('start', 27); yield* set('end', 58); yield wait(2);
  yield camera.hit('run', 'press'); yield* finishScan();
  yield* photo('硅标样', '扫描 27°—58°，曲线来自每隔 0.04°、每点 0.25 s 的实际计数。');
  yield front();
  const silicon = peaksOnScreen();
  if (silicon.length !== 3) throw Error('Expected three visible silicon peaks');
  const known = [28.442, 47.302, 56.121], errors = [];
  for (let i = 0; i < silicon.length; i++) {
   const p = yield* centerPeak(silicon[i]); errors.push(p.center - known[i]);
  }
  const error = errors.reduce((a, b) => a + b, 0) / errors.length;
  const trim = Math.round((read().zero - error) * 100) / 100;
  if (trim < G.zeroMin || trim > G.zeroMax) throw Error('Measured zero correction exceeds travel');
  yield* set('zero', trim);
  summary.readings.push({calibrationPeaks: known, observedOffsets: errors, zeroTrim: trim});
  yield* photo('零位标定', `三个硅峰的平均示值偏差为 ${error.toFixed(3)}°；零位修正设为 ${trim.toFixed(2)}°。存储曲线保留采集时零位。`, controlsView(state));
  yield front(); yield camera.hit('sample', 'press');
  yield* set('start', 34); yield* set('end', 92);
  yield camera.hit('run', 'press'); yield* finishScan();
  yield* photo('未知样品', '切换到未知面心立方粉末，扫描 34°—92°。按 sin²θ 比值核对五个峰的指标次序。');
  yield front(); const observed = peaksOnScreen();
  if (observed.length !== 5) throw Error('Expected five resolved FCC reflections');
  const N = [3, 4, 8, 11, 12], names = ['111', '200', '220', '311', '222'], estimates = [];
  for (let i = 0; i < observed.length; i++) {
   const p = yield* centerPeak(observed[i]);
   const lattice = .15406 * Math.sqrt(N[i]) / (2 * Math.sin(p.center * Math.PI / 360));
   estimates.push(lattice);
   yield* photo(names[i] + ' 衍射峰', `游标读取峰顶邻域九个计数点，扣除图上本底后重心得 2θ≈${p.center.toFixed(3)}°；对应 a≈${lattice.toFixed(5)} nm。`);
   yield front();
  }
  if (Math.max(...estimates) - Math.min(...estimates) > .0012) throw Error('Measured cubic reflections are inconsistent');
  const lattice = estimates.reduce((a, b) => a + b, 0) / estimates.length;
  summary.readings.push({indices: names, individualLatticeNm: estimates, meanLatticeNm: lattice});
  // Finish framing before anchoring the final chapter to the answer action.
  yield front();
  const finalView = screenView(state);
  yield camera.lookAt(finalView.target, finalView.horizontal, finalView.vertical, finalView.zoom);
  note('晶格计算', `按 a=λ√N/(2sinθ) 分别计算并提交均值：${lattice.toFixed(5)} nm。角度量化及计数涨落限制最后几位。`, true, 5.5);
  yield {action: 'answer', lattice: Number(lattice.toFixed(6))};
 }
 const iterator = actions(); return {next: () => iterator.next().value ?? null};
}
