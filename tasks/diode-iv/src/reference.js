import {compactReference} from './reference-compact.js';
import {FRONT as REFERENCE_FRONT} from './geometry.js';
import {referenceCamera} from '../shared/bench-reference.js';
import {G} from './geometry.js';
import {meterView, specimenView, diagnosticView, referenceView, shutterView, heaterView} from './render.js';

function linearSolve(rows, rhs) {
 const size = rows[0].length;
 const a = Array.from({length: size}, (_, j) => [
  ...Array.from({length: size}, (_, k) => rows.reduce((s, r) => s + r[j] * r[k], 0)),
  rows.reduce((s, r, i) => s + r[j] * rhs[i], 0)
 ]);
 for (let j = 0; j < size; j++) {
  let p = j;
  for (let k = j + 1; k < size; k++) if (Math.abs(a[k][j]) > Math.abs(a[p][j])) p = k;
  [a[j], a[p]] = [a[p], a[j]];
  if (Math.abs(a[j][j]) < 1e-12) throw Error('Singular public calibration');
  const pivot = a[j][j];
  for (let k = j; k <= size; k++) a[j][k] /= pivot;
  for (let k = 0; k < size; k++) if (k !== j) {
   const multiplier = a[k][j];
   for (let n = j; n <= size; n++) a[k][n] -= multiplier * a[j][n];
  }
 }
 return a.map(r => r[size]);
}

// Author-only inference; all numerical inputs are native, observed digits.
export function createPolicy(state, renderer, view, readDisplay) {
 const camera = referenceCamera(renderer, view);
 const chapters = [];
 state.referenceSummary = {chapters};
 let setBias = -.75, setShutter = 0, mode = 'DIODE', rangeSetting = 'nA';
 let derivativeReadings = false;
 const front = () => ({action: 'front'});
 const temperature = R => 273.15 + (R / 100 - 1) / .00385;
 const factor = (T, activation) => (T / 298.15) ** 3
  * Math.exp(activation / 8.617333262e-5 * (1 / 298.15 - 1 / T));
 // One ordinary viewpoint includes both native meter faces; no new action.
 let lastPose=null;
 const jointView=()=>({target:[655,-100,82],horizontal:0,vertical:80,zoom:1.45});
 function* hit(id,action,turns) {
  let value;
  try {value=camera.hit(id,action,turns);}
  catch {yield front();lastPose=null;value=camera.hit(id,action,turns);}
  yield value;
 }
 function* photo(name,caption,pose) {
  const key=JSON.stringify(pose);
  chapters.push({name,caption,step:state.action_index,duration:3.4});
  if(lastPose===key)return;
  let action;
  try {action=camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);}
  catch {yield front();action=camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);}
  yield action;lastPose=key;
 }
 function* dwell(n = 4) {
  for (let i = 0; i < n; i++) yield {action: 'wait', seconds: 2};
 }
 function* input(targetMode) {
  for (let i = 0; mode !== targetMode; i++) {
   if (i > 3) throw Error('Input selector did not switch');
   yield* hit('input', 'press');
   mode = ['DIODE', 'ZERO', '+REF', '-REF'][(['DIODE', 'ZERO', '+REF', '-REF'].indexOf(mode) + 1) % 4];
  }
 }
 function* bias(v) {
  yield* hit('bias', 'turn', (v - setBias) / .10);
  setBias = v;
 }
 function* shutter(position) {
  yield* photo('shutter', 'Manual translation of the neutral-density blade', shutterView(state));
  yield* hit('blade', 'pick');
  yield {action: 'move', right: position - setShutter, down: 0, lift: 0, frame: 'world'};
  yield {action: 'release'};
  setShutter = position;
 }
 function* raw(name) {
  yield* photo(name+'-vi-rtd','Simultaneous raw V/I, Pt100, optical power and capacitor voltage',jointView());
  let priorTemperature,prior;
  if(derivativeReadings){
   prior=readDisplay();priorTemperature=temperature(prior.junctionOhm);
   yield {action:'wait',seconds:2};
  }
  const m=readDisplay();
  if(m.overload || m.currentA===null || m.diodeV===null)throw Error('Native meter overload');
  const result={V:m.diodeV,C:m.capacitorV,I:m.currentA,T:temperature(m.junctionOhm),
   E:temperature(m.electronicsOhm),P:m.fluxMW,range:m.range};
  result.temperatureRate=priorTemperature===undefined?0:(result.T-priorTemperature)/2;
  if(prior){
   // Average the two already rendered native meter observations. Their
   // temperatures and polarization readings are paired at the same times.
   const before={V:prior.diodeV,C:prior.capacitorV,I:prior.currentA,T:priorTemperature,E:temperature(prior.electronicsOhm),P:prior.fluxMW};
   for(const key of ['V','C','I','T','E','P'])result[key]=(result[key]+before[key])/2;
  }
  return result;
 }
 const calibrations = {};
 function calibrate(samples, channel, range) {
  const full = channel !== 'I' ? 1 : G.ranges[range].fullScaleA;
  const ref = channel !== 'I' ? .5 : G.calibration.currentA[range];
  const rows = samples.map(r => {
   const x = r.sign * ref / full, t = (r.E - 298.15) / 5;
   return [1, x, x * x, t, x * t];
  });
  const [o, g, q, drift, gainDrift] = linearSolve(rows, samples.map(r => r[channel] / full));
  return {o, g, q, full, drift, gainDrift};
 }
 function invert(value, c, E) {
  const t = (E - 298.15) / 5;
  const y = value / c.full - c.o - t * c.drift;
  const g = c.g + t * c.gainDrift;
  // Stable quadratic inverse, continuous through q=0.
  return c.full * 2 * y / (g + Math.sqrt(g * g + 4 * c.q * y));
 }
 function corrected(r, range) {
  return {...r, V: invert(r.V, calibrations.V, r.E), C: invert(r.C, calibrations.C, r.E),
   I: invert(r.I, calibrations[range], r.E)};
 }
 function* actions() {
  yield* photo('standards', 'Physical reference-source units', referenceView());
  yield* hit('reference', 'turn', 20);
  yield* photo('specimen', 'Diode and Kelvin fixture', specimenView(state));
  yield* hit('bias', 'turn', -20);
  yield* photo('blade-zero', 'Blade at its physical zero stop', shutterView(state));
  yield* hit('blade', 'pick');
  yield {action: 'move', right: -250, down: 0, lift: 0, frame: 'world'};
  yield {action: 'release'};
  yield* hit('power', 'press');
  const standards = {nA: [], uA: []};
  for (let epoch = 0; epoch < 2; epoch++) {
   if (epoch) yield* dwell(4);
   for (const range of ['nA', 'uA']) {
    if (rangeSetting !== range) {
     yield* hit('range', 'press');
     rangeSetting = range;
    }
    for (const mode of ['ZERO', '+REF', '-REF']) {
     yield* input(mode);
     yield* dwell(2);
     const r = yield* raw(range + '-' + mode + '-' + epoch);
     standards[range].push({...r, sign: mode === 'ZERO' ? 0 : mode === '+REF' ? 1 : -1});
    }
   }
  }
  calibrations.V = calibrate([...standards.nA, ...standards.uA], 'V', 'nA');
  calibrations.C = calibrate([...standards.nA, ...standards.uA], 'C', 'nA');
  for (const range of ['nA', 'uA'])
   calibrations[range] = calibrate(standards[range], 'I', range);
  yield* input('DIODE');
  yield* hit('range', 'press');
  rangeSetting = 'nA';
  derivativeReadings = true;
  const reverse = [];
  // The blade was already moved to the closed mechanical stop.
  for (const range of ['nA', 'uA']) {
   if (rangeSetting !== range) {
    yield* hit('range', 'press');
    rangeSetting = range;
   }
   for (const v of range === 'nA' ? [-.08, -.18, -.30] : [-.30, -.50, -.70]) {
    yield* bias(v);
    yield* dwell();
    reverse.push(corrected(yield* raw('reverse-' + range + '-' + v), range));
   }
  }
  yield* hit('range', 'press');
  rangeSetting = 'nA';
  yield* shutter(48);
  for (const v of [-.08, -.18, -.30]) {
   yield* bias(v);
   yield* dwell();
   reverse.push(corrected(yield* raw('illuminated-reverse-' + v), 'nA'));
  }
  yield* shutter(0);
  yield* photo('heater', 'Manual heater setting', heaterView(state));
  yield* hit('heater', 'turn', 5);
  for (const v of [-.08, -.12, -.17, -.23]) {
   yield* bias(v);
   yield* dwell();
   reverse.push(corrected(yield* raw('heated-reverse-' + v), 'nA'));
  }
  const forward = [];
  yield* hit('range', 'press');
  rangeSetting = 'uA';
  for (const v of [.14, .18, .25, .36, .45, .55]) {
   yield* bias(v);
   yield* dwell();
   forward.push(corrected(yield* raw('heated-forward-' + v), 'uA'));
  }
  yield* photo('heater-off', 'Manual heater release', heaterView(state));
  yield* hit('heater', 'turn', -20);
  yield* bias(0);
  yield* dwell(14);
  for (const v of [.14, .18, .25, .36, .45, .55]) {
   yield* bias(v);
   yield* dwell();
   forward.push(corrected(yield* raw('forward-' + v), 'uA'));
  }
  // Variable projection separates linear amplitudes from nine nonlinear
  // electrical/thermal parameters; no specimen-state parameter is consulted.
  const observations = [...reverse, ...forward];
  const limits = [[.9, 2.4], [0, 150], [.05, 1.4], [1.8, 4], [.02, .65],
   [-.6, .6], [.05, .65], [0, 5], [0, .5]];
  function estimate(p) {
   if (p.some((x, i) => x < limits[i][0] || x > limits[i][1]))
    return {error: 1e30};
   const [eta, R, activation, surfaceEta, surfaceActivation, skew, recActivation,
    polarizationG, lag] = p;
   const rows = observations.map(r => {
    const T = r.T - lag * r.temperatureRate;
    const dieI = r.I - polarizationG * 1e-6 * (r.V - r.C);
    const v = r.V - dieI * R, thermalV = 8.617333262e-5 * T;
    const field = v / (surfaceEta * thermalV);
    const surfaceFactor = (T / 298.15) ** 2
     * Math.exp(surfaceActivation / 8.617333262e-5 * (1 / 298.15 - 1 / T));
    const recFactor = (T / 298.15) ** 1.5
     * Math.exp(recActivation / 8.617333262e-5 * (1 / 298.15 - 1 / T));
    const sigma = (r.range === 'nA' ? 8 : 120) + Math.abs(r.I * 1e9) * .0015;
    return [factor(T, activation) * Math.expm1(v / (eta * thermalV)),
     v, v ** 3, -r.P, surfaceFactor * Math.exp(skew * field) * Math.sinh(field),
     r.P * v, recFactor * Math.expm1(v / (2 * thermalV))].map(x => x / sigma);
   });
   const rhs = observations.map(r => (r.I * 1e9 - polarizationG * 1000 * (r.V - r.C))
    / ((r.range === 'nA' ? 8 : 120) + Math.abs(r.I * 1e9) * .0015));
   const scales = rows[0].map((_, j) => Math.sqrt(rows.reduce((s, r) => s + r[j] ** 2, 0)));
   let amplitudes;
   try {
    amplitudes = linearSolve(rows.map(r => r.map((x, j) => x / scales[j])), rhs)
     .map((x, j) => x / scales[j]);
   } catch { return {error: 1e30}; }
   const [Is, g, c, beta, surface, photoG, recombination] = amplitudes;
   const error = rows.reduce((s, row, i) => s
    + (row.reduce((sum, x, j) => sum + x * amplitudes[j], 0) - rhs[i]) ** 2, 0);
   return {eta, Is, g, c, beta, surface, photoG, recombination,
    error: error + (Is <= 0 || surface <= 0 || recombination <= 0 ? 1e12 : 0)};
  }
  function simplex(start) {
   const widths = [.12, 12, .12, .16, .06, .08, .06, .2, .04];
   const dim = start.length;
   let vertices = [start, ...start.map((_, j) => start.map((x, i) => x + (i === j ? widths[i] : 0)))]
    .map(p => ({p, ...estimate(p)}));
   for (let n = 0; n < 10000; n++) {
    vertices.sort((a, b) => a.error - b.error);
    const worst = vertices[dim], best = vertices[0];
    const center = start.map((_, j) => vertices.slice(0, dim).reduce((s, v) => s + v.p[j], 0) / dim);
    const trial = scale => {
     const p = center.map((x, j) => x + scale * (center[j] - worst.p[j]));
     return {p, ...estimate(p)};
    };
    const reflected = trial(1);
    if (reflected.error < best.error) {
     const expanded = trial(2);
     vertices[dim] = expanded.error < reflected.error ? expanded : reflected;
    } else if (reflected.error < vertices[dim - 1].error) vertices[dim] = reflected;
    else {
     const contracted = trial(reflected.error < worst.error ? .5 : -.5);
     if (contracted.error < Math.min(worst.error, reflected.error)) vertices[dim] = contracted;
     else vertices = vertices.map((v, i) => {
      if (!i) return v;
      const p = v.p.map((x, j) => (x + best.p[j]) / 2);
      return {p, ...estimate(p)};
     });
    }
    if (n > 100 && Math.max(...vertices.map(v => Math.abs(v.error - best.error))) < 1e-10) break;
   }
   return vertices.sort((a, b) => a.error - b.error)[0];
  }
  const fits = [1.4, 1.7, 2].flatMap(eta => [.35, .75].map(a =>
   simplex([eta, 25, a, 2.7, .25, .2, .3, 1, .1])));
  const result = fits.sort((a, b) => a.error - b.error)[0];
  if (!(result.Is > 0 && Number.isFinite(result.eta))) throw Error('Public observation fit failed');
  state.referenceSummary.measurements = {standards, observations, calibrations, fits, result};
  chapters.push({name:'result',caption:'Inference from raw reference and specimen observations',step:state.action_index,duration:5.5});
  yield {action: 'answer', eta: Number(result.eta.toFixed(4)), Is: Number(result.Is.toFixed(2))};
 }
 const iterator = actions();
 return compactReference(iterator,view,REFERENCE_FRONT);
}
