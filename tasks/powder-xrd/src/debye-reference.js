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
  note('Film Camera Overview', 'Copper target Debye camera: Records powder diffraction cones simultaneously. After development, the arcs are read on a millimeter scale without scanning the counting tube.', false);
  yield* photo('Cylinder and beam direction', 'A beam of light passes through the central capillary along the +x direction; the film is bent around the vertical axis to form a cylinder with a diameter of 114.60 mm. The ray itself is invisible.', cameraView());
  yield* photo('Film Angle Constant', 'Read the Cu wavelength, camera radius, and silicon reference angle. The unknown powder is marked FCC. At the cylindrical camera’s equator (z = 0), use 2θ = s/R and index the reflections using the FCC selection rules.', filmConstantsView());
  yield front();
  if (!read().power) yield camera.hit('power', 'press');
  if (read().sample !== 'Si') { yield camera.hit('sample', 'press'); yield wait(1); }
  yield* set('zero', 0); yield* set('exposure', 120); yield* set('scale', 0); yield* set('cursor', 0); yield wait(2);
  yield camera.hit('run', 'press'); yield wait(30);
  yield* photo('Exposure timing', 'Only 30 seconds of exposure was applied, and latent images were still present within the emulsion. The experiment involved changing samples and locking the timer during the exposure period; no peaks that could be misread were observed.', exposureControlsView());
  yield front(); yield wait(90); yield camera.hit('process', 'press'); yield wait(30);
  yield* photo('dark box development', 'After exposure for 120 seconds, the closed processor develops for 60 seconds; at this point, only half of the process is completed, and there are no new images on the viewing table.', exposureControlsView());
  yield front(); yield wait(30);
  yield* photo('Silicon ring photo', '1× Display the entire silicone sheet in detail. The diffraction cone intersects with the cylinder to form symmetrical arcs; the holes are not diffraction rings.');
  const standards = arcs(read().film, 20, 60).slice(0, 3), known = [28.442, 47.302, 56.121];
  if (standards.length !== 3) throw Error('Three silicon calibration arcs are required');
  const offsets = [];
  for (let i = 0; i < 3; i++) {
   const p = yield* measure(standards[i]); offsets.push(p.sMm - 57.30 * known[i] * Math.PI / 180);
   yield* photo(['Silicon 111 scale', 'Silicon 220 scale', 'Silicon 311 scale'][i], `8× review of films, aligned with the z=0 arc: s=${p.sMm.toFixed(2)} mm; comparison with the silicon reference arc length.`);
  }
  const correction = Math.round(-offsets.reduce((a, b) => a + b, 0) / offsets.length * 100) / 100;
  if (Math.abs(correction) > 1) throw Error('Film zero correction exceeds micrometer travel');
  yield front(); yield* set('zero', correction);
  summary.readings.push({siliconReferenceDeg: known, measuredOffsetsMm: offsets, zeroMm: correction});
  yield* photo('zero position of film', `Reverse the average error of the three silicon arc lengths: ZERO=${correction.toFixed(2)} mm. Only translate the origin of the ruler, without changing the slide; verify the corrected silicon arc length.`);
  yield front(); yield camera.hit('sample', 'press'); yield wait(1);
  yield camera.hit('run', 'press'); yield wait(120); yield camera.hit('process', 'press'); yield wait(60);
  yield* set('scale', 0); yield* set('cursor', 0);
  yield* photo('Unknown ring photo', 'The unknown FCC new film was exposed for 120 seconds and then developed. The first five rings were read from the low angle in the positive s direction; there may be higher-order reflections in the high angle.');
  const observed = arcs(read().film, 30, 110).slice(0, 5);
  if (observed.length !== 5) throw Error('Five unknown FCC rings must be visible');
  // Known FCC indexing from the canonical public task/model, not plate text.
  const N = [3, 4, 8, 11, 12], names = ['111', '200', '220', '311', '222'], values = [], sin2 = [];
  for (let i = 0; i < observed.length; i++) {
   const p = yield* measure(observed[i]), theta = p.sMm / (2 * 57.30);
   const a = .15406 * Math.sqrt(N[i]) / (2 * Math.sin(theta)); values.push(a); sin2.push(Math.sin(theta) ** 2);
   yield* photo(names[i] + 'Ring Measurement', `s=${p.sMm.toFixed(2)} mm → 2θ=${p.twoThetaDeg.toFixed(3)}°; ${names[i]}, N=${N[i]}, a≈${a.toFixed(5)} nm.`);
  }
  const ratios = sin2.map(v => v / sin2[0]);
  if (ratios.some((v, i) => Math.abs(v - N[i] / 3) > .02) || Math.max(...values) - Math.min(...values) > .0006)
   throw Error('Measured film rings do not consistently index as FCC');
  const lattice = values.reduce((a, b) => a + b, 0) / values.length;
  summary.readings.push({indices: names, measuredSinSquaredRatios: ratios, latticeNm: values, meanLatticeNm: lattice});
  yield front(); const pose = filmView();
  yield camera.lookAt(pose.target, pose.horizontal, pose.vertical, pose.zoom);
  note('Film lattice calculation', `Verify that the ratio of sin²θ is 3:4:8:11:12. Calculate the mean value of the measured arc lengths from five measurements, denoted as ${lattice.toFixed(5)} nm. The final answer is still in lattice (nm).`, true, 5.5);
  yield {action: 'answer', lattice: Number(lattice.toFixed(6))};
 }
 const iterator = actions(); return {next: () => iterator.next().value ?? null};
}
