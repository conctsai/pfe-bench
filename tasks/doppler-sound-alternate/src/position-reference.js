import {project} from '../shared/stage.js';
import {referenceTools} from '../shared/bench-metrology.js';
import {RULER as R} from './geometry.js';
import {meterView} from './render.js';
import {readRulerRGB} from './ruler-readout.js';

// Only FIXED, printed graduations are projected to establish search windows.
// Their actual dark RGB pixels calibrate the image. The moving index is found
// by chromatic connected components, never by projecting a moving object.
export function rulerImageOptions(view, width, height, resolved = true) {
 if (Math.abs(view.horizontal) > 1e-6)
  throw Error('Use a public level-X camera view for ruler calibration');
 const fixed = (x, y) => {
  const p = project(view, [x, y, R.markZ]);
  return {xPx: p.x * width, yPx: p.y * height};
 };
 const pixelsPerMm = (fixed(50, R.nearY).xPx - fixed(0, R.nearY).xPx) / 50;
 const row = (name, y) => ({
  name, searchRadiusPx: Math.max(1, pixelsPerMm * .5),
  halfHeightPx: Math.max(.35, pixelsPerMm * .5),
  ticks: Array.from({length: (R.xMax - R.xMin) / R.labelledEveryMm + 1}, (_, i) => {
   const mm = R.xMin + i * R.labelledEveryMm;
   return {mm, ...fixed(mm, y)};
  })
 });
 const corners = [R.xMin, R.xMax].flatMap(x =>
  [R.pointerTipY - 2, R.pointerBaseY + 2].map(y => fixed(x, y)));
 return {
  pointerBand: {
   left: Math.min(...corners.map(p => p.xPx)) - 4,
   right: Math.max(...corners.map(p => p.xPx)) + 4,
   top: Math.min(...corners.map(p => p.yPx)) - 4,
   bottom: Math.max(...corners.map(p => p.yPx)) + 4
  },
  rows: resolved ? [row('near edge of labelled ticks', R.nearY - 1.6),
   row('long labelled ticks', R.nearY - 12)] :
   [row('long labelled ticks; camera locator only', R.nearY - 12)],
  quantumMm: R.quantumMm, requireResolution: resolved
 };
}

export function createPositionPolicy(state, renderer, view) {
 // referenceTools uses action_index for captions; no motion state is read.
 const {camera, summary, note, front, wait} = referenceTools(state, renderer, view);
 const variant = state.variant;
 const broad = {target: [1500, -200, R.markZ], horizontal: 0, vertical: 85, zoom: 1.05};
 function look(pose) { return camera.lookAt(pose.target, pose.horizontal, pose.vertical, pose.zoom); }
 function pixels(resolved) {
  const frame = renderer.readSceneRGB();
  if (frame.source !== 'rendered-webgl-rgb')
   throw Error('The position-time reference requires actual rendered scene RGB');
  return readRulerRGB(frame, rulerImageOptions(view(), frame.width, frame.height, resolved));
 }
 function closeToPrintedMark(locator) {
  const mark = Math.round(locator.positionMm / R.labelledEveryMm) * R.labelledEveryMm;
  if (mark < R.xMin || mark > R.xMax) throw Error('Index outside printed ruler');
  return look({target: [mark, -200, R.markZ], horizontal: 0, vertical: 85, zoom: 6.2});
 }

 function* actions() {
  note('initial', 'Receiver trolley, voltage drive, and a separate 1 mm optical ruler with a coplanar enamel index.', false);
  note('controller', 'Native frequency counter: received/source frequency, DRIVE in V, and raw CLOCK in s. The knob has voltage, not speed, calibration.');
  yield look(meterView());
  // A public voltage adjustment, not a speed acquisition or conversion.
  yield camera.hit('speed', 'turn', -.5);
  yield camera.hit('run', 'press');
  yield wait(.2);
  yield front();
  yield look(broad);
  const locate1 = pixels(false);
  yield closeToPrintedMark(locate1);
  const first = pixels(true);
  note('x1', `Enamel index at ${first.positionMm} mm on the 1 mm ruler after the settling wait. Reading/camera actions do not advance time.`, false);

  const dt = .75;
  yield wait(dt);
  yield front();
  yield look(broad);
  const locate2 = pixels(false);
  yield closeToPrintedMark(locate2);
  const second = pixels(true);
  note('x2', `Enamel index at ${second.positionMm} mm, following the single public wait(${dt}). Both endpoints are read from rendered ruler pixels.`, false);
  const speed = (second.positionMm - first.positionMm) / (1000 * dt);

  yield front();
  yield look(meterView());
  const native = renderer.readPaintedDisplay();
  if (native.frequency === null) throw Error('No painted complete frequency gate');
  const frequency = Number(native.frequency), source = Number(native.source);
  const df = source - frequency;
  if (df === 0 || speed === 0) throw Error('No resolved displacement or Doppler shift');
  const c = speed * (variant === 'echo' ? source + frequency : source) / df;
  note('frequency', `Native display: RECEIVED ${native.frequency} Hz; SOURCE ${native.source} Hz; DRIVE ${native.drive} V; CLOCK ${native.clock} s.`, false);
  summary.readings.push({
   method: 'actual scene RGB index / observed fixed ink ticks / public wait',
   x1Mm: first.positionMm, x2Mm: second.positionMm, dt,
   speedMps: speed, frequencyHz: frequency, sourceHz: source,
   paintedFrequency: native.frequency, paintedClock: native.clock,
   x1Pixels: first.diagnostics, x2Pixels: second.diagnostics,
   cameraLocatorPixels: [locate1.diagnostics, locate2.diagnostics]
  });
  note('pre-answer', `Human calculation: displacement ${second.positionMm - first.positionMm} mm in ${dt} s gives signed speed ${speed.toFixed(6)} m/s. Using the displayed ${native.frequency} Hz gives c ≈ ${c.toFixed(2)} m/s.`, false);
  yield {action: 'answer', c};
 }
 const iterator = actions();
 return {next: () => iterator.next().value ?? null};
}
