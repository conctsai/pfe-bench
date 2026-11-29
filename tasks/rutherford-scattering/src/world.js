import {common, keys, number} from '../shared/validate.js';
import {G, layoutFor} from './geometry.js';
import {clamp, quantize, rutherfordBarn, solidAngleSr, arealAtomsM2,
 scatteringRate, randomStream, exponentialInterval, acceptedCrossSection} from './physics.js';

export function createWorld(config) {
 const seed = common(config, 'rutherford-scattering');
 const instrument = keys(config.instrument ?? {}, ['variant'], 'instrument');
 const variant = instrument.variant ?? (seed % 2 ? 'bench' : 'module');
 if (!['bench', 'module'].includes(variant)) throw Error('Invalid instrument.variant');
 const initial = keys(config.initial ?? {}, ['angleDeg', 'gateSeconds', 'power', 'shutter'], 'initial');
 const numeric = (key, fallback, lo, hi, step) => quantize(initial[key] === undefined ? fallback
  : number(initial[key], lo, hi, 'initial.' + key), step);
 const bool = (key, fallback) => {
  const value = initial[key] ?? fallback;
  if (typeof value !== 'boolean' || initial[key] === null) throw Error('Invalid initial.' + key);
  return value;
 };
 const random = randomStream(seed);
 const materials = [
  {material: 'Au', Z: 79, atomicMass: 196.97},
  {material: 'Ag', Z: 47, atomicMass: 107.87},
  {material: 'Pt', Z: 78, atomicMass: 195.08}
 ];
 const foil = materials[Math.floor(random() * materials.length)];
 const energyMeV = quantize(4.8 + 1.6 * random(), .01);
 const requestedAngleDeg = [50, 55, 60, 65, 70][Math.floor(random() * 5)];
 const massUgCm2 = Math.round(45 + 40 * random());
 const fluxPerS = quantize(1.2 + 1.2 * random(), .001) * 1e9;
 const backgroundPerS = .25 + 1.1 * random();
 const l = G.layouts[variant];
 const atomsM2 = arealAtomsM2(massUgCm2, foil.atomicMass);
 const omegaSr = solidAngleSr(l.apertureRadiusMm, l.distanceMm);
 // Every calibration item below is physically engraved on the instrument.
 const calibration = {
  material: foil.material, Z: foil.Z, energyMeV, atomicMass:foil.atomicMass, requestedAngleDeg, massUgCm2,
  arealDensity21: quantize(atomsM2 / 1e21, .001),
  apertureRadiusMm: l.apertureRadiusMm, distanceMm: l.distanceMm,
  omegaMsr: quantize(omegaSr * 1000, .001), efficiency: 1,
  tolerancePercent: G.crossSectionTolerance * 100
 };
 // A thin-foil primary beam and isotropic diffuse backing component are
 // independent physical scattering populations. Their source-bound mixture
 // is unknown; shuttered ambient cannot remove the diffuse component.
 const primaryCoefficient=(.52+.16*random())*rutherfordBarn(energyMeV,foil.Z,90)/4;
 const diffuseCoefficient=(.35+.30*random())*primaryCoefficient/Math.sin(requestedAngleDeg*Math.PI/360)**4;
 const deadTimeSeconds=quantize(.0015+.001*random(),.000001);calibration.deadTimeMilliseconds=deadTimeSeconds*1000;Object.freeze(calibration);
 const angular=theta=>primaryCoefficient/Math.sin(theta*Math.PI/360)**4+diffuseCoefficient;
 const pulses = randomStream((seed ^ 0x9e3779b9) >>> 0);
 const state = {
  phase: 'active', action_index: 0, clicks: [], result: null, variant,
  t: 0, power: bool('power', false), shutter: bool('shutter', false),
  angleDeg: numeric('angleDeg', 35, G.angleMin, G.angleMax, G.angleResolution),
  gateSeconds: numeric('gateSeconds', 120, G.gateMin, G.gateMax, 1),
  running: false, counts: 0, elapsedSeconds: 0, fluenceG: 0,
  gateAngleDeg: null, gateShutter: null, history: [], notice: 'READY'
 };
 let destroyed = false, pulseRate = 0, nextPulse = Infinity, lastAccepted=-Infinity;
 const alive = () => { if (destroyed) throw Error('World destroyed'); };
 const active = () => { alive(); if (state.phase !== 'active') throw Error('Session ended'); };

 function read() {
  alive();
  return {
   power: state.power, running: state.running, shutter: state.shutter,
   angleDeg: quantize(state.angleDeg, .1), gateSeconds: state.gateSeconds,
   counts: state.power ? state.counts : null,
   elapsedSeconds: state.power ? quantize(state.elapsedSeconds, .1) : null,
   fluxGPerS: state.power ? (state.shutter ? quantize(fluxPerS / 1e9, .001) : 0) : null,
   fluenceG: state.power ? quantize(state.fluenceG, .001) : null,
   notice: state.notice, calibration: {...calibration}
  };
 }
 function record() {
  if (state.elapsedSeconds <= 0) return;
  state.history.push({angleDeg: state.gateAngleDeg, shutter: state.gateShutter,
   counts: state.counts, elapsedSeconds: quantize(state.elapsedSeconds, .1),
   fluenceG: quantize(state.fluenceG, .001)});
  if (state.history.length > 16) state.history.shift();
 }
 function clear() {
  state.counts = 0; state.elapsedSeconds = 0; state.fluenceG = 0;
  state.gateAngleDeg = null; state.gateShutter = null; nextPulse = Infinity;lastAccepted=-Infinity;
 }
 function turn(id, turns) {
  active(); number(turns, -20, 20, 'turns');
  if (!['angle', 'gate'].includes(id)) return false;
  if (state.running) { state.notice = 'LOCKED DURING COUNT'; return false; }
  if (id === 'angle') state.angleDeg = quantize(clamp(state.angleDeg + turns * G.anglePitch,
   G.angleMin, G.angleMax), G.angleResolution);
  else state.gateSeconds = Math.round(clamp(state.gateSeconds + turns * G.gatePitch, G.gateMin, G.gateMax));
  // Stale readings are not associated with the new angle/preset.
  clear(); state.notice = 'READY'; return true;
 }
 function press(id) {
  active();
  if (id === 'power') {
   if (state.running) { state.running = false; record(); }
   state.power = !state.power; state.notice = state.power ? 'READY' : 'POWER OFF';
  } else if (id === 'shutter') {
   if (state.running) { state.notice = 'LOCKED DURING COUNT'; return false; }
   state.shutter = !state.shutter; clear(); state.notice = 'READY';
  } else if (id === 'reset') {
   if (state.running) { state.notice = 'STOP BEFORE RESET'; return false; }
   clear(); state.notice = 'READY';
  } else if (id === 'run') {
   if (!state.power) return false;
   if (state.running) { state.running = false; record(); state.notice = 'HOLD'; }
   else {
    clear(); state.gateAngleDeg = state.angleDeg; state.gateShutter = state.shutter;
    pulseRate = backgroundPerS + (state.shutter ? fluxPerS*atomsM2*1e-28*acceptedCrossSection(state.angleDeg,l.apertureRadiusMm,l.distanceMm,angular) : 0);
    nextPulse = exponentialInterval(pulseRate, pulses);
    state.running = true; state.notice = 'COUNTING';
   }
  } else return false;
  return true;
 }
 function advance(seconds) {
  active(); number(seconds, 0, 120, 'seconds'); state.t += seconds;
  if (!state.running || seconds === 0) return;
  const end = Math.min(state.gateSeconds, state.elapsedSeconds + seconds);
  // One renewal stream per gate: splitting a wait does not alter the pulse trace.
  while (nextPulse <= end) {
   if(nextPulse-lastAccepted>=deadTimeSeconds){state.counts++;lastAccepted=nextPulse;}
   nextPulse += exponentialInterval(pulseRate, pulses);
  }
  state.elapsedSeconds = end;
  state.fluenceG = state.gateShutter ? fluxPerS / 1e9 * end : 0;
  if (end >= state.gateSeconds) { state.running = false; state.notice = 'COMPLETE'; record(); }
 }
 function answer(action) {
  active(); keys(action, ['action', 'crossSection'], 'answer');
  if (action.action !== 'answer') throw Error('Invalid answer action');
  const crossSection = number(action.crossSection, -Number.MAX_VALUE, Number.MAX_VALUE, 'crossSection');
  const target = angular(requestedAngleDeg);
  const ok = Math.abs(crossSection - target) <= G.crossSectionTolerance * target;
  state.result = {correct: ok, submitted: {crossSection}, checks: {crossSection: ok}};
  state.phase = ok ? 'success' : 'failed';
  return structuredClone(state.result);
 }
 return {state, read, turn, press, advance, answer, destroy() { destroyed = true; }};
}
