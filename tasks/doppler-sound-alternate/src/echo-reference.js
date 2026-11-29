import {referenceTools} from '../shared/bench-metrology.js';
import {meterView, trolleyView} from './render.js';
import {samplerView} from './sampler-render.js';
import {RULER as R} from './geometry.js';

// Retained arithmetic for the previous continuous, unsigned-IF apparatus.
// This remains a valid alternative after the necessary signal calibration.
export function reduceEchoIF(rest, samples) {
 if (samples.length !== 2) throw Error('Reference reduction expects two observed records');
 const f0 = rest.sourceHz, solutions = [];
 for (const side of [-1, 1]) {
  const loHz = f0 + side * rest.frequencyHz;
  const choices = samples.map(s => [-1, 1].map(branch => {
   const rfHz = loHz + branch * s.second.frequencyHz;
   return {rfHz, branch, c: s.speedMps * (f0 + rfHz) / (f0 - rfHz)};
  }).filter(r => r.rfHz > 0 && Number.isFinite(r.c) && r.c > 0));
  for (const a of choices[0]) for (const b of choices[1]) {
   const c = (a.c + b.c) / 2;
   solutions.push({loHz, c, rfHz: [a.rfHz, b.rfHz], branches: [a.branch, b.branch],
    estimates: [a.c, b.c], spread: Math.abs(a.c - b.c) / c});
  }
 }
 solutions.sort((a, b) => a.spread - b.spread);
 if (!solutions.length || solutions[0].spread > .01 ||
     (solutions[1] && solutions[1].spread < .01)) throw Error('Ambiguous native IF records');
 return solutions[0];
}

// Only the printed 2 kHz analog band and two native clock/baseband readings.
// No raw signal, exact IF, LO calibration, private speed or target bound.
export function recoverSignedIF(first, second) {
 if (first.sampleHz === second.sampleHz) throw Error('No independent sample clock');
 const found = [], bandHz = 2000;
 const nMax = Math.ceil(bandHz / first.sampleHz) + 1;
 for (let n = -nMax; n <= nMax; n++) {
  const candidate = first.frequencyHz + n * first.sampleHz;
  if (Math.abs(candidate) > bandHz + .1) continue;
  const m = Math.round((candidate - second.frequencyHz) / second.sampleHz);
  if (Math.abs(candidate - second.frequencyHz - m * second.sampleHz) <= .15)
   found.push(candidate);
 }
 if (found.length !== 1) throw Error('Native clock records do not identify one IF band');
 return found[0];
}

export function reduceSignedEcho(samples) {
 const recede = samples.find(s => s.speedMps > 0);
 const approach = samples.find(s => s.speedMps < 0);
 if (!recede || !approach) throw Error('No two signed motion records');
 const f0 = recede.second.sourceHz, a = recede.speedMps, z = approach.speedMps;
 const differenceHz = approach.signedIFHz - recede.signedIFHz;
 if (!(differenceHz > 0)) throw Error('Wrong recovered Doppler ordering');
 // Exact two-way RF difference. Stable LO cancels as in the successful
 // benchmark route. Unequal measured speeds are allowed; no symmetry test.
 const A = 2 * f0 * (a - z) - differenceHz * (a + z);
 const c = (A + Math.sqrt(A * A - 4 * differenceHz ** 2 * a * z)) / (2 * differenceHz);
 return {c, differenceHz, velocities: [a, z]};
}

export function createEchoPositionPolicy(state, renderer, view, readDisplay) {
 const {camera, summary, note, front, wait, turnTo} = referenceTools(state, renderer, view);
 const read = () => {
  const d = readDisplay();
  for (const key of ['sourceHz', 'positionMm', 'clockS', 'driveV', 'sampleHz'])
   if (!Number.isFinite(d[key])) throw Error('Missing native readout: ' + key);
  if (!Number.isInteger(d.positionMm)) throw Error('Position is not native integer mm');
  return d;
 };
 function* photo(name, caption, pose) {
  note(name, caption);
  yield camera.lookAt(pose.target, pose.horizontal, pose.vertical, pose.zoom);
 }
 function recordNote(name, d) {
  note(name, `Counter: ${d.positionMm} mm, ${d.clockS.toFixed(3)} s, BASEBAND ${d.frequencyHz.toFixed(1)} Hz, Fs ${d.sampleHz.toFixed(1)} Hz, SOURCE ${d.sourceHz.toFixed(0)} Hz.`, false);
 }
 function* clockAt(rate, name) {
  yield front();
  yield* photo(name, 'Physical sample-clock control and I/Q acquisition display.', samplerView());
  yield* turnTo('sampler', rate, () => read().sampleHz, 10);
 }
 function* backToCounter(name) {
  yield front();
  yield* photo(name, 'Sampled echo counter with native baseband, clock rate, position and time.', meterView());
 }
 function* actions() {
  note('initial', 'Moving reflector, independent optical position metrology and clocked I/Q phase sampler.', false);
  yield* photo('controller', 'Sampled echo instrument; native signed baseband and raw position/time.', meterView());
  const initial = read();
  yield front();
  yield* photo('reflector', 'Reflecting plate and REFLECTOR chassis nameplate.', trolleyView({x: initial.positionMm}));
  yield front();
  yield* photo('pickup', 'Optical pickup, independent millimetre ruler/index and X / mm telemetry.',
   {target: [initial.positionMm + 20, -65, 150], horizontal: 20, vertical: 72, zoom: 2.8});
  yield* clockAt(200, 'sampler-initial');
  yield* backToCounter('drive');
  yield* turnTo('speed', 1.75, () => read().driveV, .5);

  const samples = [];
  for (const [name, direction] of [['receding', 1], ['approaching', -1]]) {
   if (read().motorOn) { yield camera.hit('run', 'press'); yield wait(.16); }
   if (read().sampleHz !== 200) {
    yield* clockAt(200, name + '-clock');
    yield* backToCounter(name + '-start');
   }
   if (read().direction !== direction) yield camera.hit('direction', 'press');
   yield camera.hit('clear', 'press'); yield camera.hit('run', 'press');
   yield wait(.2);
   const first = read();
   if (first.frequencyHz === null) throw Error('No first complete sampled gate');
   recordNote(name + '-first', first);
   if (direction === 1) {
    yield front();
    const mark = Math.round(first.positionMm / R.labelledEveryMm) * R.labelledEveryMm;
    yield* photo('ruler', 'Coplanar enamel index and 1 mm ruler at the first recorded position.',
     {target: [mark, -200, R.markZ], horizontal: 0, vertical: 85, zoom: 4.5});
   }
   yield* clockAt(205, name + '-samples');
   yield wait(.75);
   note(name + '-second-samples', 'New complete I/Q record acquired at the changed physical clock setting.', false);
   yield* backToCounter(name + '-counter');
   const second = read();
   if (second.frequencyHz === null) throw Error('No second complete sampled gate');
   recordNote(name + '-second', second);
   const dt = second.clockS - first.clockS, dxMm = second.positionMm - first.positionMm;
   const speedMps = dxMm / (1000 * dt);
   if (!(dt > 0) || direction * speedMps <= 0) throw Error('No resolved signed motion');
   const sample = {direction, first, second, dt, dxMm, speedMps,
    signedIFHz: recoverSignedIF(first, second),
    provenance: 'native mm, ms, baseband and sample-clock digits only'};
   samples.push(sample); summary.readings.push(sample);
   yield camera.hit('run', 'press'); yield wait(.16);
  }
  const reduction = reduceSignedEcho(samples);
  summary.reduction = reduction;
  note('stationary-return', 'Motor off; the most recent complete stationary sample record is displayed.', false);
  yield {action: 'answer', c: reduction.c};
 }
 const iterator = actions();
 return {next: () => iterator.next().value ?? null};
}
