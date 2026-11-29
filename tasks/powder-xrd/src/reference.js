import {referenceTools} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {fitPeakCentres} from './peak-fit.js';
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
  summary.readings.push({kind: 'plotted-integer-graph', ...g});
  const pixels = g.heights.filter(v => v !== null).sort((a,b)=>a-b);
  const baseline = pixels[Math.floor(pixels.length/2)];
  const threshold = baseline + Math.max(4,Math.ceil((Math.max(...pixels)-baseline)*.025));
  const angles = []; let group = [];
  const finish = () => {
   if (group.length >= 2) {
    const weight = group.reduce((s, i) => s + g.heights[i]-baseline, 0);
    const pixel = group.reduce((s, i) => s + i * (g.heights[i]-baseline), 0) / weight;
    angles.push(g.start + pixel / (G.graphWidth - 1) * (g.end - g.start));
   }
   group = [];
  };
  for (let i = 0; i < g.heights.length; i++) {
   if ((g.heights[i] ?? 0) > threshold) group.push(i); else finish();
  }
  finish(); return angles;
 }
 function* centerPeak(approximateAngle) {
  const g = read().graph, index = Math.round((approximateAngle - g.start) / .04);
  const offsets = [-10,-9,-8,...Array.from({length:11},(_,i)=>i-5),8,9,10], points = [];
  for (const offset of offsets) {
   const i=index+offset; yield* set('cursor',i);
   const c=read().cursor;
   if (!c || c.index!==i) throw Error('Cursor did not reach the observed channel');
   points.push({...c, role:Math.abs(offset)>=8?'background':'signal'});
  }
  const background=points.filter(p=>p.role==='background');
  const meanX=background.reduce((s,p)=>s+p.angle,0)/background.length;
  const meanY=background.reduce((s,p)=>s+p.cps,0)/background.length;
  const slope=background.reduce((s,p)=>s+(p.angle-meanX)*(p.cps-meanY),0)/background.reduce((s,p)=>s+(p.angle-meanX)**2,0);
  let weighted=0, weight=0;
  for(const p of points.filter(p=>p.role==='signal')) {
   const signal=Math.max(0,p.cps-meanY-slope*(p.angle-meanX));
   weighted+=p.angle*signal; weight+=signal;
  }
  if (!(weight>0)) throw Error('No measured peak above local background');
  const center=weighted/weight;
  yield* set('cursor',Math.round((center-g.start)/.04));
  const result={sample:g.sample,center,points,background:{meanAngle:meanX,meanCps:meanY,slopeCpsPerDegree:slope}};
  summary.readings.push(result); return result;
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
  // One external Si line suffices for the common zero. Other standard peaks
  // remain visible and available; no private transport-centroid correction.
  const known = [28.442], errors = [];
  for (let i = 0; i < known.length; i++) {
   const p = yield* centerPeak(silicon[i]); errors.push(p.center - known[i]);
  }
  const error = errors.reduce((a, b) => a + b, 0) / errors.length;
  const trim = Math.round((read().zero - error) * 100) / 100;
  if (trim < G.zeroMin || trim > G.zeroMax) throw Error('Measured zero correction exceeds travel');
  yield* set('zero', trim);
  summary.readings.push({calibrationPeaks: known, observedOffsets: errors, zeroTrim: trim});
  yield* photo('零位标定', `Si 111 原生通道的外标修正设为 ${trim.toFixed(2)}°。局部本底来自六个邻近通道；存储曲线保留采集时零位。`, controlsView(state));
  yield front(); yield camera.hit('sample', 'press');
  yield* set('start', 34); yield* set('end', 92);
  yield camera.hit('run', 'press'); yield* finishScan();
  yield* photo('未知样品', '切换到未知面心立方粉末，扫描 34°—92°。按 sin²θ 比值核对五个峰的指标次序。');
  yield front(); const observed = peaksOnScreen();
  if (observed.length !== 5) throw Error('Expected five resolved FCC reflections');
  const N = [3, 4, 8, 11, 12], names = ['111', '200', '220', '311', '222'], centres = [];
  for (let i = 0; i < observed.length; i++) {
   const p = yield* centerPeak(observed[i]); centres.push(p.center);
   yield* photo(names[i] + ' 衍射峰', `原生游标显示整数计数；十一峰区通道扣除六个侧带通道估计的局部本底后，示值重心约 ${p.center.toFixed(3)}°。此处尚未把单峰示值当作晶格答案。`);
   yield front();
  }
  // Keep the public acquisition/cursor cadence. Only measured arithmetic changes:
  // retain the measured sub-trim residual, then fit a and dimensionless d/R together.
  // Five peaks are optional redundancy, NOT a requirement of the instrument/grader.
  const residualZero = error + trim;
  const correctedCentres = centres.map(x => x - residualZero);
  const fit = fitPeakCentres(correctedCentres, N);
  if (Math.max(...fit.individualLatticeNm) - Math.min(...fit.individualLatticeNm) > .0012)
   throw Error('Measured cubic reflections are inconsistent with ray-circle geometry');
  const lattice = fit.lattice;
  summary.readings.push({indices: names, measuredCentresDeg: centres, measuredResidualZeroDeg: residualZero,
   correctedCentresDeg: correctedCentres, fittedOffsetRatio: fit.ratio,
   individualLatticeNm: fit.individualLatticeNm, residualsDeg: fit.residualsDeg, fittedLatticeNm: lattice});
  // Existing overview action doubles as a completed-geometry chapter, no new macro.
  note('测量后全景', '扫描已完成：实际探测器停在末角，毛细管仍在束线上；右侧屏幕保留 FCC 曲线。LIVE 末角不是游标峰中心。');
  yield front();
  const finalView = screenView(state);
  yield camera.lookAt(finalView.target, finalView.horizontal, finalView.vertical, finalView.zoom);
  note('晶格计算', `屏幕保留原始 FCC 通道。用硅校正的峰中心联合拟合晶格与射线几何，提交 a=${lattice.toFixed(5)} nm；计数涨落和角度量化限制末位。`, true, 5.5);
  yield {action: 'answer', lattice: Number(lattice.toFixed(6))};
 }
 const iterator = actions(); return {next: () => iterator.next().value ?? null};
}
