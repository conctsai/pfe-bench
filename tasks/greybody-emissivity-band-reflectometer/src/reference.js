import {referenceTools} from '../shared/bench-metrology.js';
import {G, layoutFor} from './geometry.js';
import {emissivityFromReadings} from './physics.js';

export function createPolicy(state, renderer, view, readDisplay) {
 const {camera, summary, note, turnTo, front, wait} = referenceTools(state, renderer, view);
 const L = layoutFor(state); // Variant selects cameras only; no specimen data is read.
 const read = () => {
  const r = readDisplay();
  if (r.overload || !Number.isFinite(r.signalMV)) throw Error('Radiometer is out of range');
  return r;
 };
 const temperature = value => turnTo('temperature', value, () => read().setpointC, G.temperaturePitch);
 const distance = value => turnTo('distance', value, () => read().distanceMM, G.distancePitch);
 function* photo(name, caption, pose = L.meterView) {
  yield front();
  note(name, caption);
  yield camera.lookAt(pose.target, pose.horizontal, pose.vertical, pose.zoom);
 }
 const record = name => {
  const r = read();
  summary.readings.push({name, ...r});
  return r;
 };
 function compare(black, sample, dark) {
  if (black.distanceMM !== sample.distanceMM || !black.stable || !sample.stable
   || Math.abs(black.blackC - sample.sampleC) > .2)
   throw Error('Reference requires equal geometry and thermal equilibrium');
  return emissivityFromReadings({blackMV:black.signalMV, sampleMV:sample.signalMV,
   darkMV:dark.signalMV, blackC:black.blackC, sampleC:sample.sampleC,
   ambientC:dark.ambientC, referenceEmissivity:G.referenceEmissivity});
 }
 function* actions() {
  note('仪器概览', '用同温双辐射源、共同探测器和环境快门比较有效发射率。', false);
  yield* photo('标准与样品', '辨认黑体腔、灰体盘和相同直径的辐射口；标准发射率刻为 0.995。', L.sourceView);
  yield front();
  if (read().shutterOpen) yield camera.hit('shutter', 'press');
  if (read().source !== 'BB') yield camera.hit('source', 'press');
  yield* temperature(160);
  yield* distance(200);
  if (!read().heater) yield camera.hit('power', 'press');
  for (let i = 0; !read().stable; i++) {
   if (i >= 6) throw Error('Thermal equilibrium was not reached');
   yield wait(120);
  }
  yield* photo('同温平衡', '加热设为 160.0 °C；等待双接触温度计均稳定，不能只读设定值。', L.heaterView);
  yield wait(14);
  const dark = record('环境快门背景');
  yield* photo('暗背景', '关闭环境温度快门，记录 U₀ = ' + dark.signalMV.toFixed(2) + ' mV。');
  yield front();
  yield camera.hit('shutter', 'press');
  yield wait(14);
  const black = record('黑体，200 mm');
  yield* photo('黑体读数', '打开快门，黑体位；d = 200 mm，Uᵦ = ' + black.signalMV.toFixed(2) + ' mV。');
  yield front();
  yield camera.hit('source', 'press');
  yield wait(14);
  const sample = record('样品，200 mm');
  const first = compare(black, sample, dark);
  yield* photo('样品读数', '只切换辐射源，温度和距离不变；Uₛ = ' + sample.signalMV.toFixed(2) + ' mV。');
  yield front();
  yield* distance(260);
  yield wait(14);
  const sampleFar = record('样品，260 mm');
  yield* photo('几何复核', '将探测器移至 260 mm：信号应减小。新距离必须重新测量黑体。', L.geometryView);
  yield front();
  yield camera.hit('source', 'press');
  yield wait(14);
  const blackFar = record('黑体，260 mm');
  const second = compare(blackFar, sampleFar, dark);
  yield* photo('复测黑体', '在 260 mm 重测黑体。两组各自保持共同几何，扣背景后分别求比值。');
  const emissivity = (first + second) / 2;
  note('发射率结果', '按 ε = 0.995 × (Uₛ−U₀)/(Uᵦ−U₀)，并用温度计作微小四次方修正；两次结果 '
   + first.toFixed(3) + '、' + second.toFixed(3) + '，平均 ' + emissivity.toFixed(3) + '。', true, 6);
  yield {action:'answer', emissivity};
 }
 const iterator = actions();
 return {next:() => iterator.next().value ?? null};
}
