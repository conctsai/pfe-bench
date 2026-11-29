import {referenceCamera} from '../shared/bench-reference.js';
import {gaugeView, massView, meterView, referenceView} from './render.js';

// Reference-only reduction of individual visible readings.
export function opticalAngle(voltage, calibration, channel) {
  const points = calibration.map(p => [p.volts[channel], p.degrees * Math.PI / 180])
    .sort((a, b) => a[0] - b[0]);
  let index = points.findIndex(p => p[0] >= voltage);
  if (index < 0) index = points.length - 1;
  const start = Math.max(0, Math.min(points.length - 5, index - 2));
  const local = points.slice(start, start + 5);
  return local.reduce((sum, p, i) => sum + p[1] * local.reduce((weight, q, j) =>
    i === j ? weight : weight * (voltage - q[0]) / (p[0] - q[0]), 1), 0);
}

export function dynamicMatrix(samples, spacingS) {
  let xx = 0, xy = 0, yy = 0, ax = 0, ay = 0, bx = 0, by = 0;
  for (let i = 1; i < samples.length - 1; i++) {
    const [x, y] = samples[i];
    const a = samples[i - 1][0] + samples[i + 1][0];
    const b = samples[i - 1][1] + samples[i + 1][1];
    xx += x * x; xy += x * y; yy += y * y;
    ax += a * x; ay += a * y; bx += b * x; by += b * y;
  }
  const det = xx * yy - xy * xy;
  if (det < 1e-16) throw Error('Visible motion does not resolve both coordinates');
  const C = [(ax * yy - ay * xy) / det, (ay * xx - ax * xy) / det,
    (bx * yy - by * xy) / det, (by * xx - bx * xy) / det];
  const disc = (C[0] - C[3]) ** 2 + 4 * C[1] * C[2];
  if (disc <= 0) throw Error('Recorded modes are not real');
  const roots = [(C[0] + C[3] + Math.sqrt(disc)) / 2,
    (C[0] + C[3] - Math.sqrt(disc)) / 2];
  const rates = roots.map(c => {
    if (Math.abs(c) >= 2) throw Error('Mode is outside the selected interval');
    return (Math.acos(c / 2) / spacingS) ** 2;
  });
  const alpha = (rates[0] - rates[1]) / (roots[0] - roots[1]);
  const beta = rates[0] - alpha * roots[0];
  return {D: C.map((c, i) => alpha * c + (i === 0 || i === 3 ? beta : 0)), rates};
}

export function modalRates(samples, spacingS) {
  return dynamicMatrix(samples, spacingS).rates;
}

export function inferGravity(a, b, separationMM, inclinationDeg) {
  const invariant = ({D}) => {
    const R = D[2] / D[1];
    return {R, H: R * (D[0] + D[1])};
  };
  const A = invariant(a), B = invariant(b);
  return separationMM / 1000 * (A.H - B.H) / (A.R - B.R)
    / Math.cos(inclinationDeg * Math.PI / 180);
}

export function createPolicy(state, renderer, view, read) {
  const camera = referenceCamera(renderer, view);
  const summary = {chapters: []};
  state.referenceSummary = summary;
  const front = () => ({action: 'front'});
  const photo = v => camera.lookAt(v.target, v.horizontal, v.vertical, v.zoom);
  const wait = seconds => ({action: 'wait', seconds});
  const note = (name, caption, duration = 3.4) =>
    summary.chapters.push({name, caption, step: state.action_index, duration});

  function* cursorReading(t) {
    yield camera.hit('cursor', 'turn', (t - read().cursorS) / 0.5);
    const r = read();
    if (!Number.isFinite(r.ch1V) || !Number.isFinite(r.ch2V))
      throw Error('Cursor is outside the recorded trace');
    return {t: r.cursorS, v: r.ch1V - r.ch2V, volts: [r.ch1V, r.ch2V]};
  }
  function* crossing(left, right) {
    while (right.t - left.t > 0.0041) {
      const mid = yield* cursorReading((left.t + right.t) / 2);
      if (mid.v >= 0) right = mid; else left = mid;
    }
    return left.t - left.v * (right.t - left.t) / (right.v - left.v);
  }
  function* readClock() {
    const brackets = [];
    let previous = yield* cursorReading(0);
    for (let t = 0.25; t <= 5; t += 0.25) {
      const current = yield* cursorReading(t);
      if (previous.v < 0 && current.v >= 0) brackets.push([previous, current]);
      previous = current;
    }
    if (brackets.length < 2) throw Error('Too few visible reference intersections');
    const first = yield* crossing(...brackets[0]);
    const last = yield* crossing(...brackets.at(-1));
    return (last - first) / (brackets.length - 1);
  }
  function* position(indication) {
    yield front(); yield photo(massView(state));
    for (let i = 0; i < 8; i++) {
      const current = read().rulerMM;
      if (Math.abs(current - indication) <= 0.5) break;
      yield camera.hit('mass', 'turn', (indication - current) / 20);
      if (i === 7) throw Error('Carriage did not settle');
    }
    return read().rulerMM;
  }
  function* measure(pivot, clock, calibration) {
    yield front();
    if (read().pivot !== pivot) yield camera.hit('pivot', 'press');
    yield photo(meterView());
    yield camera.hit('run', 'press');
    yield camera.hit('capture', 'press');
    yield wait(5.5);
    const samples = [];
    for (let i = 0; i <= 20; i++) {
      const r = yield* cursorReading(i * 0.25);
      samples.push(r.volts.map((v, j) => opticalAngle(v, calibration, j)));
    }
    const result = dynamicMatrix(samples, 0.25 / clock);
    note('Coupled optical trace', `Suspension ${pivot}: 21 individual paired cursor readings. Two independently calibrated angular coordinates; squared modal rates ${result.rates.map(v => v.toFixed(4)).join(' / ')} rad^2/s^2.`);
    yield camera.hit('run', 'press');
    return result;
  }
  function* actions() {
    yield photo(gaugeView(state));
    let previous = -Infinity;
    for (let i = 0; i < 4; i++) {
      yield camera.hit('span', 'turn', 20);
      if (read().jawSpanMM === previous) break;
      previous = read().jawSpanMM;
    }
    const separation = read().jawSpanMM;
    note('Pivot spacing', `Seated center-distance jaws: ${separation.toFixed(1)} mm.`);
    yield camera.hit('gauge', 'press');
    yield front(); yield photo(referenceView());
    const inclination = read().inclinationDeg;
    note('Angular reference', `Shaft inclinometer: ${inclination.toFixed(1)} deg.`);
    yield front(); yield photo(meterView());
    yield camera.hit('amplitude', 'turn', (2 - read().amplitudeDeg) / 4);
    yield front();
    yield camera.hit('rotorAmplitude', 'turn', (2 - read().rotorAmplitudeDeg) / 4);
    yield photo(meterView());
    yield camera.hit('sweep', 'turn', -2);
    yield camera.hit('source', 'press');
    const calibration = [];
    for (let degrees = -3; degrees <= 3; degrees += 1) {
      yield front(); yield photo(referenceView());
      yield camera.hit('edge', 'turn', (degrees - read().referenceDeg) / 4);
      const angle = read().referenceDeg;
      yield front(); yield photo(meterView());
      yield camera.hit('capture', 'press'); yield wait(0.6);
      const r = yield* cursorReading(0.2);
      calibration.push({degrees: angle, volts: r.volts});
      note('Optical reference', `Native EDGE ${angle.toFixed(1)} deg; cursor ${r.t.toFixed(3)} s, ${r.volts.map(v => v.toFixed(3)).join(' / ')} V.`);
    }
    yield camera.hit('sweep', 'turn', 4.5);
    yield camera.hit('source', 'press');
    yield camera.hit('capture', 'press'); yield wait(5.5);
    const clock = yield* readClock();
    note('Clock reference', `1.000000 Hz physical source; manually bracketed same-direction intersections give ${clock.toFixed(6)} indicated s per real second.`);
    yield camera.hit('source', 'press');
    const values = [];
    for (const target of [400, 480]) {
      const indication = yield* position(target);
      note('Carriage', `Nearest native ruler marking: ${indication.toFixed(1)} mm. Its absolute calibration is not used in this reduction.`);
      const a = yield* measure('A', clock, calibration);
      const b = yield* measure('B', clock, calibration);
      values.push(inferGravity(a, b, separation, inclination));
    }
    if (Math.abs(values[0] - values[1]) > 0.04 * Math.max(...values))
      throw Error('Independent geometric reductions disagree');
    const g = (values[0] + values[1]) / 2;
    note('Reduction', `The off-diagonal acceleration ratio gives I/J; the first-row sum cancels the equal-and-opposite leaf torque. Reversing the body and applying the parallel-axis identity eliminates its unknown mass distribution and the rotor inertia. Two independent observed carriage settings give ${values.map(v => v.toFixed(4)).join(' / ')} m/s^2, mean g=${g.toFixed(4)} m/s^2.`, 6);
    yield {action: 'answer', g};
  }
  const iterator = actions();
  return {next: () => iterator.next().value ?? null};
}
