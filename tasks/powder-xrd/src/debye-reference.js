import {referenceTools} from '../shared/bench-metrology.js';
import {F, filmView, cameraView, filmConstantsView, exposureControlsView} from './debye-geometry.js';

// Only the same quantized transmitted-light pixels, graduations and micrometer
// readout that the renderer paints. No specimen, reciprocal vectors or latent dose.
const median = a => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
function equator(f) {
 if (!f) throw Error('Develop and view a real exposure first');
 const y = Math.floor(f.height / 2);
 return Array.from({length: f.width}, (_, x) => (f.grey[y * f.width + x] + f.grey[(y - 1) * f.width + x]) / 2);
}
function arcs(f, lo, hi) {
 const row = equator(f), background = median(row), found = []; let group = [];
 const mm = x => f.left + (x + .5) / f.width * (f.right - f.left);
 function end() {
  if (!group.length) return;
  const sum = group.reduce((s, x) => s + background - row[x], 0);
  found.push(group.reduce((s, x) => s + mm(x) * (background - row[x]), 0) / sum); group = [];
 }
 row.forEach((v, x) => { if (mm(x) >= lo && mm(x) <= hi && background - v > 10) group.push(x); else end(); });
 end(); return found;
}

export function createFilmPolicy(state, renderer, view, readDisplay) {
 const {camera, summary, note, turnTo, front, wait} = referenceTools(state, renderer, view);
 // Also support the released recorder's chapter field without changing legacy policies.
 state.referenceChapters = summary.chapters;
 const read = () => readDisplay();
 const pitch = {exposure: F.exposurePitch, cursor: F.carriagePitch, zero: F.zeroPitch, scale: 1};
 const set = (id, value) => turnTo(id, value, () => read()[id === 'cursor' ? 'carriage' : id === 'scale' ? 'scaleIndex' : id], pitch[id]);
 function* photo(name, caption, pose = filmView()) {
  yield front(); note(name, caption);
  yield camera.lookAt(pose.target, pose.horizontal, pose.vertical, pose.zoom);
 }
 function* measure(approximate) {
  yield front(); yield* set('scale', 3);
  yield* set('cursor', Math.round((approximate - read().zero) * 100) / 100);
  const f = read().film, row = equator(f), mm = x => f.left + (x + .5) / f.width * (f.right - f.left);
  const candidates = arcs(f, approximate - 1, approximate + 1);
  if (candidates.length !== 1) throw Error('Expected one resolved arc at the chosen graduation');
  const center = candidates[0], quiet = row.filter((v, x) => Math.abs(mm(x) - center) > 1 && Math.abs(mm(x) - center) < 1.6);
  const background = median(quiet); let weight = 0, weighted = 0;
  row.forEach((v, x) => {
   if (Math.abs(mm(x) - center) > .85) return;
   const w = Math.max(0, background - v); weight += w; weighted += mm(x) * w;
  });
  if (!(weight > 0)) throw Error('Underexposed film cannot be measured');
  yield* set('cursor', Math.round((weighted / weight - read().zero) * 100) / 100);
  const r = read(), measured = {sample: r.film.sample, sMm: r.s,
   twoThetaDeg: r.s / 57.30 * 180 / Math.PI, magnification: r.magnification, graduationMm: .1};
  summary.readings.push(measured); return measured;
 }
 function* actions() {
  note('胶片相机总览', '铜靶德拜相机：同时记录粉末衍射锥，显影后在毫米刻度下读弧线，不扫描计数管。', false);
  yield* photo('圆筒与束向', '光束沿 +x 穿过中心毛细管；胶片绕竖直轴弯成直径 114.60 mm 的圆筒。射线本身不可见。', cameraView());
  yield* photo('胶片测角常数', '读取 Cu 波长、相机半径和硅标准参考角；未知粉末仅标为 FCC。依公共任务的圆筒几何，在赤道 z=0 用 2θ=s/R；指标由已知 FCC 选择定则确定，不由铭牌提供。', filmConstantsView());
  yield front();
  if (!read().power) yield camera.hit('power', 'press');
  if (read().sample !== 'Si') { yield camera.hit('sample', 'press'); yield wait(1); }
  yield* set('zero', 0); yield* set('exposure', 120); yield* set('scale', 0); yield* set('cursor', 0); yield wait(2);
  yield camera.hit('run', 'press'); yield wait(30);
  yield* photo('曝光时序', '只曝光了 30 s，乳剂内仍是潜影。曝光期间换样和定时器锁定；没有可偷读的峰位。', exposureControlsView());
  yield front(); yield wait(90); yield camera.hit('process', 'press'); yield wait(30);
  yield* photo('暗盒显影', '曝光 120 s 后，密闭处理器显影 60 s；此时只完成一半，阅片台尚无新照片。', exposureControlsView());
  yield front(); yield wait(30);
  yield* photo('硅环照片', '1× 显示展开的整张硅胶片。衍射锥与圆筒相交成对称弧线；孔洞不是衍射环。');
  const standards = arcs(read().film, 20, 60).slice(0, 3), known = [28.442, 47.302, 56.121];
  if (standards.length !== 3) throw Error('Three silicon calibration arcs are required');
  const offsets = [];
  for (let i = 0; i < 3; i++) {
   const p = yield* measure(standards[i]); offsets.push(p.sMm - 57.30 * known[i] * Math.PI / 180);
   yield* photo(['硅111刻度', '硅220刻度', '硅311刻度'][i], `8× 阅片，在 z=0 对准弧线：s=${p.sMm.toFixed(2)} mm；与硅参考弧长比较。`);
  }
  const correction = Math.round(-offsets.reduce((a, b) => a + b, 0) / offsets.length * 100) / 100;
  if (Math.abs(correction) > 1) throw Error('Film zero correction exceeds micrometer travel');
  yield front(); yield* set('zero', correction);
  summary.readings.push({siliconReferenceDeg: known, measuredOffsetsMm: offsets, zeroMm: correction});
  yield* photo('胶片零位', `将三个硅弧长的平均误差取反：ZERO=${correction.toFixed(2)} mm。只平移尺的原点，不改变底片；核对修正后的硅弧长。`);
  yield front(); yield camera.hit('sample', 'press'); yield wait(1);
  yield camera.hit('run', 'press'); yield wait(120); yield camera.hit('process', 'press'); yield wait(60);
  yield* set('scale', 0); yield* set('cursor', 0);
  yield* photo('未知环照片', '未知 FCC 新胶片曝光 120 s 后显影。按正 s 方向从低角读前五环；高角还可能有更高阶反射。');
  const observed = arcs(read().film, 30, 110).slice(0, 5);
  if (observed.length !== 5) throw Error('Five unknown FCC rings must be visible');
  // Known FCC indexing from the canonical public task/model, not plate text.
  const N = [3, 4, 8, 11, 12], names = ['111', '200', '220', '311', '222'], values = [], sin2 = [];
  for (let i = 0; i < observed.length; i++) {
   const p = yield* measure(observed[i]), theta = p.sMm / (2 * 57.30);
   const a = .15406 * Math.sqrt(N[i]) / (2 * Math.sin(theta)); values.push(a); sin2.push(Math.sin(theta) ** 2);
   yield* photo(names[i] + '环测距', `s=${p.sMm.toFixed(2)} mm → 2θ=${p.twoThetaDeg.toFixed(3)}°；${names[i]}，N=${N[i]}，a≈${a.toFixed(5)} nm。`);
  }
  const ratios = sin2.map(v => v / sin2[0]);
  if (ratios.some((v, i) => Math.abs(v - N[i] / 3) > .02) || Math.max(...values) - Math.min(...values) > .0006)
   throw Error('Measured film rings do not consistently index as FCC');
  const lattice = values.reduce((a, b) => a + b, 0) / values.length;
  summary.readings.push({indices: names, measuredSinSquaredRatios: ratios, latticeNm: values, meanLatticeNm: lattice});
  yield front(); const pose = filmView();
  yield camera.lookAt(pose.target, pose.horizontal, pose.vertical, pose.zoom);
  note('胶片晶格计算', `核对 sin²θ 比为 3:4:8:11:12，由五个实测弧长求均值 ${lattice.toFixed(5)} nm。答案仍为 lattice（nm）。`, true, 5.5);
  yield {action: 'answer', lattice: Number(lattice.toFixed(6))};
 }
 const iterator = actions(); return {next: () => iterator.next().value ?? null};
}
