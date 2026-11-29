import {G} from './geometry.js';
import {clamp} from './physics.js';
import {RX} from './dispersion-signal.js';

const round = (x, digits) => Number(x.toFixed(digits));
export function scopeAxis(rx) {
 return rx.run ?? rx.records[rx.lastRecord] ?? null;
}
function atFrequency(record, frequency) {
 if (!record || frequency < record.lowMHz - .00051 || frequency > record.highMHz + .00051) return null;
 const n = Math.round((frequency - record.lowMHz) / (record.highMHz - record.lowMHz) * RX.intervals);
 return record.samples[clamp(n, 0, RX.intervals)] ?? null;
}
export function cursorValues(rx, id) {
 const index = rx[id], axis = scopeAxis(rx);
 if (!axis) return {index, frequencyMHz: null, nmrMV: null, loadMV: null, calMV: null, hallT: null, hallSource: null};
 const frequency = axis.lowMHz + (axis.highMHz - axis.lowMHz) * index / RX.intervals;
 const n = atFrequency(rx.records.NMR, frequency), l = atFrequency(rx.records.LOAD, frequency), c = atFrequency(rx.records.CAL, frequency);
 return {index, frequencyMHz: round(frequency, 3), nmrMV: n?.signalMV ?? null,
  loadMV: l?.signalMV ?? null, calMV: c?.signalMV ?? null,
  hallT: n?.fieldT ?? atFrequency(axis, frequency)?.fieldT ?? null,
  hallSource: n ? 'N' : axis.input === 'LOAD' ? 'L' : axis.input === 'CAL' ? 'Q' : 'N'};
}
export function acquisitionReadout(rx) {
 const axis = scopeAxis(rx);
 const meta = r => r ? {lowMHz: round(r.lowMHz, 3), highMHz: round(r.highMHz, 3),
  phaseDeg: r.phaseDeg, power: r.power, firstHallT: r.samples[0]?.fieldT ?? null,
  lastHallT: r.samples.at(-1)?.fieldT ?? null} : null;
 const cursor = id => {
  const r = cursorValues(rx, id);
  return {...r, ...(rx.input === 2 ? {loadMV: null} : {calMV: null})};
 };
 return {phaseDeg: rx.phaseDeg, spanMHz: rx.spanMHz, input: RX.inputs[rx.input],
  rfMHz: round(rx.rfMHz, 3), status: rx.status,
  scope: {lowMHz: axis ? round(axis.lowMHz, 3) : null, highMHz: axis ? round(axis.highMHz, 3) : null,
   NMR: meta(rx.records.NMR), LOAD: rx.input === 2 ? null : meta(rx.records.LOAD),
   CAL: rx.input === 2 ? meta(rx.records.CAL) : null,
   A: cursor('cursorA'), B: cursor('cursorB')}};
}

// Single-shot ramp generator and XY recorder. There is no peak search or
// calculated center in this hardware. Only wait advances RF, spins and ADC.
export function createAcquisition(state, model, initialUniform, fieldStep) {
 const path = model.createReceivePath({uniform: initialUniform, f: state.frequencyMHz, power: state.power});
 const rx = state.rx = {phaseDeg: 0, spanMHz: 2, input: 0,
  cursorA: 128, cursorB: 384, rfMHz: state.frequencyMHz,
  status: 'CW', run: null, lastRecord: 'NMR', records: {NMR: null, LOAD: null, CAL: null}};
 state.signalMV = model.mixer(path.instantaneous(initialUniform, rx.rfMHz, state.power), rx.rfMHz, 0, 'NMR', state.power);
 Object.assign(state.winding, {phase: 0, span: (rx.spanMHz - RX.spanMin) / RX.spanPitch, cursorA: 1, cursorB: 3});
 function stop(status = 'CW') {
  rx.run = null; rx.status = status; rx.rfMHz = state.frequencyMHz;
 }
 function changed() { stop(); }
 function turn(id, turns) {
  if (id === 'phase') {
   const p = Math.round((rx.phaseDeg + turns * RX.phasePitch) / RX.phaseQuantum) * RX.phaseQuantum;
   rx.phaseDeg = round((p % 360 + 360) % 360, 1);
   state.winding.phase = rx.phaseDeg / RX.phasePitch; changed();
  } else if (id === 'span') {
   rx.spanMHz = round(clamp(rx.spanMHz + turns * RX.spanPitch, RX.spanMin, RX.spanMax), 3);
   state.winding.span = (rx.spanMHz - RX.spanMin) / RX.spanPitch; changed();
  } else if (id === 'cursorA' || id === 'cursorB') {
   rx[id] = clamp(Math.round(rx[id] + turns * RX.cursorPitch), 0, RX.intervals);
   state.winding[id] = rx[id] / RX.cursorPitch;
  } else return false;
  return true;
 }
 function nativeSample(run, index) {
  return {frequencyMHz: round(run.lowMHz + (run.highMHz - run.lowMHz) * index / RX.intervals, 3),
   signalMV: round(state.signalMV, 2), fieldT: round(state.fieldT, 4)};
 }
 function press(id) {
  if (id === 'input') { rx.input = (rx.input + 1) % RX.inputs.length; changed(); return true; }
  if (id !== 'acquire') return false;
  if (rx.run) { stop('STOPPED'); return true; }
  const lowMHz = Math.max(G.frequencyMin, state.frequencyMHz - rx.spanMHz / 2);
  const highMHz = Math.min(G.frequencyMax, state.frequencyMHz + rx.spanMHz / 2);
  rx.rfMHz = lowMHz;
  const run = {lowMHz, highMHz, phaseDeg: rx.phaseDeg, input: RX.inputs[rx.input], power: state.power,
   elapsed: 0, samples: [], next: 1};
  run.samples.push(nativeSample(run, 0));
  rx.run = run; rx.status = 'ACQUIRE';
  return true;
 }
 function advance(seconds) {
  let left = seconds;
  while (left > 1e-12) {
   const run = rx.run;
   const toSample = run ? run.next * RX.rampS / RX.intervals - run.elapsed : Infinity;
   const dt = Math.min(left, RX.integrationS, toSample);
   const uniformMid = fieldStep(dt);
   const f = run ? run.lowMHz + (run.highMHz - run.lowMHz) * (run.elapsed + dt / 2) / RX.rampS : state.frequencyMHz;
   const q = path.step(uniformMid, f, state.power, dt);
   const voltage = model.mixer(q, f, rx.phaseDeg, RX.inputs[rx.input], state.power);
   state.signalMV += (voltage - state.signalMV) * (-Math.expm1(-dt / RX.filterS));
   left -= dt;
   if (run) {
    run.elapsed += dt;
    rx.rfMHz = run.lowMHz + (run.highMHz - run.lowMHz) * run.elapsed / RX.rampS;
    if (Math.abs(run.elapsed - run.next * RX.rampS / RX.intervals) < 1e-10) {
     run.samples.push(nativeSample(run, run.next)); run.next++;
     if (run.next > RX.intervals) {
      rx.records[run.input] = {...run, samples: run.samples.map(s => ({...s}))};
      rx.lastRecord = run.input; stop('HOLD');
     }
    }
   } else rx.rfMHz = state.frequencyMHz;
  }
 }
 return {turn, press, advance, changed, read: () => acquisitionReadout(rx)};
}
