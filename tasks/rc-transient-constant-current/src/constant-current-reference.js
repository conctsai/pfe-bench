import {compactReference} from './reference-compact.js';
import {CC_FRONT as REFERENCE_FRONT} from './constant-current-geometry.js';
import {referenceCamera} from '../shared/bench-reference.js';
import {CC_SOURCE, CC_CALIBRATION, CC_LOGGER, CC_GUARD} from './constant-current-geometry.js';
import {CC} from './constant-current-physics.js';

export function createConstantCurrentPolicy(state, renderer, view, read) {
  const camera = referenceCamera(renderer, view);
  const chapters = [];
  state.referenceSummary = {chapters};
  const front = () => ({action: 'front'});
  const logger = () => camera.lookAt(CC_LOGGER, 0, read().panel.hardened ? 48 : 0, 1.7);
  const patch = () => camera.lookAt(CC_CALIBRATION, 0, 0, 2.2);
  const cursor = (id, index) => camera.hit(id, 'turn',
    (index - read().panel[id + 'Index']) / CC.cursorSamplesPerTurn);
  const mode = position => camera.hit('mode', 'turn',
    (position - read().panel.selectorPosition) / CC.modeDetentsPerTurn);
  const route = index => camera.hit('route', 'turn', (index - read().panel.routeIndex) / CC.rangeDetentsPerTurn);
  function note(name, caption) {
    chapters.push({name, caption, step: state.action_index + 1, duration: 3.6});
  }
  function selected(id) {
    const s = read().cursors[id];
    if (!s || s.voltageV === null || s.currentUA === null) throw Error('Unresolved public cursor');
    return structuredClone(s);
  }
  function solve(matrix, values) {
    const rows = matrix.map((row, i) => [...row, values[i]]), n = rows.length;
    for (let j = 0; j < n; j++) {
      let pivot = j;
      for (let i = j + 1; i < n; i++) if (Math.abs(rows[i][j]) > Math.abs(rows[pivot][j])) pivot = i;
      [rows[j], rows[pivot]] = [rows[pivot], rows[j]];
      if (Math.abs(rows[j][j]) < 1e-12) throw Error('Insufficient public measurement rank');
      const scale = rows[j][j];
      rows[j] = rows[j].map(v => v / scale);
      for (let i = 0; i < n; i++) if (i !== j) {
        const factor = rows[i][j];
        rows[i] = rows[i].map((v, k) => v - factor * rows[j][k]);
      }
    }
    return rows.map(row => row[n]);
  }
  function regression(rows, values) {
    const scales = rows[0].map((_, j) => Math.sqrt(rows.reduce((sum, row) => sum + row[j] ** 2, 0)));
    const x = rows.map(row => row.map((value, j) => value / scales[j]));
    const normal = scales.map((_, i) => scales.map((_, j) =>
      x.reduce((sum, row) => sum + row[i] * row[j], 0)));
    const rhs = scales.map((_, i) => x.reduce((sum, row, k) => sum + row[i] * values[k], 0));
    return solve(normal, rhs).map((value, j) => value / scales[j]);
  }
  function integral(points, clockGain, fn) {
    const n = points.length - 1;
    const h = (points.at(-1).t - points[0].t) / (n * clockGain);
    return h / 3 * points.reduce((sum, p, k) =>
      sum + (k === 0 || k === n ? 1 : k % 2 ? 4 : 2) * fn(p), 0);
  }

  function* basic() {
    note('source', 'Public source and shunt displays.'); chapters[0].step = 0;
    yield camera.lookAt(CC_SOURCE, 0, 0, 2.5);
    yield camera.hit('current', 'turn', (3 - read().panel.currentSetUA) / CC.currentPerTurnUA);
    if (read().panel.complianceV !== 7.5) yield camera.hit('compliance', 'turn', (7.5 - read().panel.complianceV) / CC.compliancePerTurnV);
    yield mode(2); yield front(); yield logger();
    yield camera.hit('volts', 'turn',
      (3 - CC.voltsPerDiv.indexOf(read().panel.selectedVoltsPerDiv)) / CC.rangeDetentsPerTurn);
    yield camera.hit('acquire', 'press'); yield {action: 'wait', seconds: 2};
    yield cursor('cursorA', 20); yield cursor('cursorB', 200);
    note('charge', 'Individually selected time, voltage and current readings.');
    const A = selected('A'), B = selected('B');
    yield front(); yield mode(1); yield logger();
    yield camera.hit('acquire', 'press'); yield {action: 'wait', seconds: 2};
    yield cursor('cursorA', 0); yield cursor('cursorB', 900);
    note('hold', 'Raw source-open decay record.');
    const H = selected('A'), J = selected('B');
    const dt = B.tSeconds - A.tSeconds, I = (A.currentUA + B.currentUA) / 2;
    let C = I * dt / (B.voltageV - A.voltageV);
    if (H.voltageV - J.voltageV >= .003) {
      const tau = (J.tSeconds - H.tSeconds) / Math.log(H.voltageV / J.voltageV);
      const q = Math.exp(-dt / tau);
      C = I * tau * (1 - q) / (B.voltageV - A.voltageV * q);
    }
    yield camera.hit('memory', 'press');
    note('result', 'Capacitance derived from the displayed readings.');
    yield {action: 'answer', C: Number(C.toFixed(3))};
  }

  function* hardened() {
    note('references', 'Physical input selector and individually marked reference standards.'); chapters[0].step = 0;
    yield front(); yield route(1); yield {action: 'wait', seconds: 2};
    yield {action: 'wait', seconds: 2};
    yield front(); yield logger();
    const zero = structuredClone(read().panel);
    const fields = ['voltageV', 'polarizationV', 'currentUA'];
    // Marked values on the actual V, P, I, clock and capacitor standards.
    const standards = [5.000, 2.500, 8.000], clockHz = 1.000000, standardC = .4700;
    const columns = [];
    for (let j = 0; j < 3; j++) {
      yield front(); yield route(j + 2); yield front(); yield logger();
      yield {action: 'wait', seconds: 2};
      yield {action: 'wait', seconds: 2};
      const digits = read().panel;
      columns.push(fields.map(field => (digits[field] - zero[field]) / standards[j]));
    }
    const matrix = fields.map((_, i) => columns.map(col => col[i]));
    const corrected = s => {
      if (s.polarizationV === null) throw Error('Unresolved polarization cursor');
      const [V, P, I] = solve(matrix, fields.map(field => s[field] - zero[field]));
      return {t: s.tSeconds, V, P, I};
    };
    yield front(); yield route(1); yield {action: 'wait', seconds: 2};
    yield {action: 'wait', seconds: 2};
    yield front(); yield logger();
    yield camera.hit('timebase', 'turn',
      (2 - CC.timebasesSeconds.indexOf(read().panel.selectedTimebaseSeconds)) / CC.rangeDetentsPerTurn);
    yield camera.hit('volts', 'turn',
      (3 - CC.voltsPerDiv.indexOf(read().panel.selectedVoltsPerDiv)) / CC.rangeDetentsPerTurn);
    yield front(); yield route(5); yield front(); yield logger();
    yield camera.hit('acquire', 'press'); yield {action: 'wait', seconds: 2};
    const step = [];
    for (let k = 0; k <= 20; k++) {
      yield cursor('cursorA', k * 40);
      const point = selected('A'); step.push({...point, t: point.tSeconds});
    }
    yield {action: 'wait', seconds: 2};
    const plateau = read().panel;
    const responses = fields.map(field => {
      const rows = [], values = [];
      const normalize = point => (point[field] - step[0][field]) / (plateau[field] - step[0][field]);
      // Twice-integrated KCL measures both denominator coefficients without
      // estimating derivatives of quantized standard-step digits.
      for (let end = 4; end <= 20; end += 2) {
        const points = step.slice(0, end + 1), t = points.at(-1).tSeconds;
        rows.push([normalize(points.at(-1)), integral(points, 1, normalize)]);
        values.push(t * t / 2 - integral(points, 1, p => (t - p.tSeconds) * normalize(p)));
      }
      const [second, first] = regression(rows, values);
      if (!(second > 0 && first > 0)) throw Error('Unresolved public ladder response');
      return {first, second};
    });
    function reconstruct(record) {
      return record.map((point, k) => {
        const start = Math.max(0, Math.min(k - 4, record.length - 9));
        const neighbors = record.slice(start, start + 9);
        const h = record[1].tSeconds - record[0].tSeconds;
        const rows = neighbors.map(p => {
          const u = (p.tSeconds - point.tSeconds) / h;
          return [1, u, u * u, u ** 3, u ** 4, u ** 5, u ** 6];
        });
        const raw = {...point};
        fields.forEach((field, j) => {
          const polynomial = regression(rows, neighbors.map(p => p[field]));
          raw[field] = polynomial[0] + responses[j].first * polynomial[1] / h +
            responses[j].second * 2 * polynomial[2] / (h * h);
        });
        return corrected(raw);
      });
    }
    note('response', 'Individually selected standard-step digits measure the coupled passive recorder response.');
    yield front(); yield route(6); yield front(); yield logger();
    yield {action: 'wait', seconds: 2};
    if (read().panel.selectedTimebaseSeconds !== CC.timebasesSeconds[3]) yield camera.hit('timebase', 'turn',
      (3 - CC.timebasesSeconds.indexOf(read().panel.selectedTimebaseSeconds)) / CC.rangeDetentsPerTurn);
    yield camera.hit('volts', 'turn',
      (3 - CC.voltsPerDiv.indexOf(read().panel.selectedVoltsPerDiv)) / CC.rangeDetentsPerTurn);
    yield camera.hit('acquire', 'press');
    yield {action: 'wait', seconds: 2}; 
    const clock = [];
    for (let k = 0; k <= 10; k++) {
      yield cursor('cursorA', k * 100); clock.push(corrected(selected('A')));
    }
    const crossings = [];
    for (let k = 1; k < clock.length; k++) {
      const a = clock[k - 1], b = clock[k], level = standards[0] / 2;
      if (a.V < level && b.V >= level) {
        crossings.push(a.t + (b.t - a.t) * (level - a.V) / (b.V - a.V));
      }
    }
    if (crossings.length < 2) throw Error('Unresolved public clock period');
    const clockGain = (crossings[1] - crossings[0]) * clockHz;
    note('clock', 'Manual cursor points and repeated rising crossings of the marked clock standard.');
    yield front(); yield route(0);
    yield camera.hit('probe', 'turn', -read().panel.probeRange / CC.rangeDetentsPerTurn);
    yield camera.hit('fixture', 'turn', (1 - read().panel.fixtureIndex) / CC.rangeDetentsPerTurn);
    yield front(); yield camera.lookAt(CC_SOURCE, 0, 0, 2.5);
    yield camera.hit('current', 'turn', (4 - read().panel.currentSetUA) / CC.currentPerTurnUA);
    if (read().panel.complianceV !== 7.5) yield camera.hit('compliance', 'turn', (7.5 - read().panel.complianceV) / CC.compliancePerTurnV);
    yield mode(0); yield {action: 'wait', seconds: 2};
    yield mode(2); yield front(); yield logger();
    if (read().panel.selectedTimebaseSeconds !== CC.timebasesSeconds[3]) yield camera.hit('timebase', 'turn',
      (3 - CC.timebasesSeconds.indexOf(read().panel.selectedTimebaseSeconds)) / CC.rangeDetentsPerTurn);
    yield camera.hit('acquire', 'press'); yield {action: 'wait', seconds: 2};
    
    const standard = [];
    for (let k = 0; k <= 30; k++) {
      yield cursor('cursorA', k * 30); standard.push(selected('A'));
    }
    const standardPoints = reconstruct(standard);
    const standardRows = [], standardValues = [];
    for (let start = 4; start < 24; start += 6) {
      const points = standardPoints.slice(start, start + 7);
      standardRows.push([points.at(-1).V - points[0].V, integral(points, clockGain, p => p.V)]);
      standardValues.push(integral(points, clockGain, p => p.I));
    }
    const probeC = regression(standardRows, standardValues)[0] - standardC;
    note('standard-charge', 'Manually selected capacitor-standard transient measures the attached probe load.');
    yield front();
    yield camera.hit('fixture', 'turn', -read().panel.fixtureIndex / CC.rangeDetentsPerTurn);
    yield front(); yield camera.lookAt(CC_GUARD, 0, 62, 3.2);
    yield camera.hit('guard', 'pick');
    yield {action: 'move', right: 250, down: 0, lift: 0, frame: 'world'};
    yield {action: 'release'};
    note('guard', 'Grounded carriage at its mechanical stop; visible gap scale.');
    yield front(); yield camera.lookAt(CC_SOURCE, 0, 0, 2.5);
    yield camera.hit('current', 'turn', (2 - read().panel.currentSetUA) / CC.currentPerTurnUA);
    if (read().panel.complianceV !== 7.5) yield camera.hit('compliance', 'turn', (7.5 - read().panel.complianceV) / CC.compliancePerTurnV);
    yield mode(0); yield {action: 'wait', seconds: 2}; yield {action: 'wait', seconds: 2};
    yield mode(2); yield front(); yield logger();
    if (read().panel.selectedTimebaseSeconds !== CC.timebasesSeconds[3]) yield camera.hit('timebase', 'turn',
      (3 - CC.timebasesSeconds.indexOf(read().panel.selectedTimebaseSeconds)) / CC.rangeDetentsPerTurn);
    yield camera.hit('acquire', 'press');
    yield {action: 'wait', seconds: 2}; 
    yield cursor('cursorB', 0);
    const records = [[]];
    for (let k = 0; k <= 28; k++) {
      yield cursor('cursorA', k * 30);
      records[0].push(selected('A'));
    }
    note('charge', 'Low-current record: individually selected coupled V, P, I and time digits.');
    yield front(); yield camera.lookAt(CC_SOURCE, 0, 0, 2.5);
    yield camera.hit('current', 'turn', (12 - read().panel.currentSetUA) / CC.currentPerTurnUA);
    yield mode(0); yield {action: 'wait', seconds: 2}; yield {action: 'wait', seconds: 2};
    yield mode(2);
    yield front(); yield logger(); yield camera.hit('acquire', 'press');
    yield {action: 'wait', seconds: 2}; 
    records.push([]);
    for (let k = 0; k <= 28; k++) {
      yield cursor('cursorA', k * 30);
      records[1].push(selected('A'));
    }
    note('high-charge', 'Higher-current record spans a different dielectric bias.');
    yield front(); yield mode(1); yield logger();
    yield camera.hit('acquire', 'press');
    yield {action: 'wait', seconds: 2}; 
    records.push([]);
    for (let k = 0; k <= 28; k++) {
      yield cursor('cursorA', k * 30);
      records[2].push(selected('A'));
    }
    note('hold', 'Source-open record separates nonlinear storage from field-dependent loss.');
    const rows = [], values = [];
    records.forEach(record => {
      const reconstructed = reconstruct(record);
      for (let start = 0; start <= 14; start += 2) {
        const raw = record.slice(start, start + 15).map(p => ({...p, t: p.tSeconds}));
        const points = reconstructed.slice(start, start + 15);
        const origin = raw[0].tSeconds, duration = raw.at(-1).tSeconds - origin;
        // The weight and its first three derivatives vanish at both ends.
        // Integration by parts applies the measured recorder inverse to the
        // weight, not to noisy endpoint slopes.
        const weight = (t, order = 0) => {
          const u = (t - origin) / duration, coefficients = [1, -4, 6, -4, 1];
          return 256 * coefficients.reduce((sum, coefficient, k) => {
            const power = k + 4;
            let factor = coefficient;
            for (let j = 0; j < order; j++) factor *= power - j;
            return sum + factor * u ** (power - order);
          }, 0) / duration ** order;
        };
        const measuredIntegral = order => solve(matrix, fields.map((field, j) =>
          integral(raw, 1, p => (p[field] - zero[field]) *
            (weight(p.tSeconds, order) - responses[j].first * weight(p.tSeconds, order + 1) +
              responses[j].second * weight(p.tSeconds, order + 2)))));
        const [V, P, I] = measuredIntegral(0);
        const [dV] = measuredIntegral(1);
        const cubic = order => integral(points, 1, p => p.V ** 3 * weight(p.t, order));
        rows.push([-dV, -cubic(1) / 3, V / clockGain, cubic(0) / clockGain,
          (V - P) / clockGain]);
        values.push(I / clockGain);
      }
    });
    // Reference-only arithmetic on manually selected, displayed digits.
    const coefficients = regression(rows, values);
    const C = coefficients[0] - probeC;
    state.referenceSummary.measurements = {responseDenominatorDisplay: responses,
      clockGain, probeUF: probeC, coefficients};
    yield camera.hit('memory', 'press');
    note('result', 'Zero-bias main capacitance from the displayed nonlinear charge balance.');
    yield {action: 'answer', C: Number(C.toFixed(3))};
  }
  const iterator = read().panel.hardened ? hardened() : basic();
  return compactReference(iterator,view,REFERENCE_FRONT);
}
