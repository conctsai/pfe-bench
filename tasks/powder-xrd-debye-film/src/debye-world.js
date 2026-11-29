import {common, keys, number} from '../shared/validate.js';
import {XRAY, clamp, quantize} from './physics.js';
import {F} from './debye-geometry.js';
import {powderCones, filmRaster} from './debye-physics.js';

export function createFilmWorld(config) {
 const seed = common(config, 'powder-xrd');
 keys(config.instrument ?? {}, ['variant'], 'instrument');
 if (config.instrument?.variant !== 'debye-film') throw Error('Invalid instrument.variant');
 const initial = config.initial ?? {};
 keys(initial, ['exposure', 'zero', 'carriage', 'magnification', 'sample', 'power','filmShrink'], 'initial');
 const setting = (id, value, lo, hi, q) => quantize(initial[id] === undefined ? value : number(initial[id], lo, hi, 'initial.' + id), q);
 const exposure = setting('exposure', 120, F.exposureMin, F.exposureMax, 1);
 const zero = setting('zero', 0, F.zeroMin, F.zeroMax, .01);
 const carriage = setting('carriage', 0, -F.carriageLimit, F.carriageLimit, .01);
 const magnification = initial.magnification ?? 1, sample = initial.sample ?? 'Si', power = initial.power ?? false;
 if (!F.magnifications.includes(magnification)) throw Error('Invalid initial.magnification');
 if (!['Si', 'FCC'].includes(sample)) throw Error('Invalid initial.sample');
 if (typeof power !== 'boolean') throw Error('Invalid initial.power');
 let rng = seed >>> 0;
 const random = () => {
  rng = (rng + 0x6d2b79f5) >>> 0; let x = rng;
  x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
 };
 // Specimen, mounting registration and incident flux never leave this closure.
 const lattice = .390 + .050 * random();
 const origin = (random() < .5 ? -1 : 1) * (.18 + .25 * random()); // mm on film
 const flux = (4800 + 800 * random()) * F.radius ** 2; // photons / s / sr
 // Wet development/drying contracts the emulsion along its long axis.
 // The camera geometry and lattice draws remain exactly the original draws.
 const filmShrink=number(initial.filmShrink??(.88+.06*random()),.85,1,'filmShrink');
 const state = {phase: 'active', action_index: 0, clicks: [], result: null, variant: 'debye-film',
  t: 0, power, warmup: 0, sample, sampleAngle: sample === 'Si' ? 0 : Math.PI,
  exposure, zero, carriage, scaleIndex: F.magnifications.indexOf(magnification),
  running: false, processing: false, exposedSeconds: 0, processSeconds: 0,
  filmStage: 'fresh', filmNumber: 0, storedFilmNumber: 0,
  message: power ? 'WARMING UP' : 'TUBE OFF',
  winding: {exposure: exposure / F.exposurePitch, cursor: carriage / F.carriagePitch,
   zero: zero / F.zeroPitch, scale: F.magnifications.indexOf(magnification)}};
 let latent = null, memory = null, cache = null, cacheKey = '', destroyed = false;
 const alive = () => { if (destroyed) throw Error('World destroyed'); };
 const active = () => { alive(); if (state.phase !== 'active') throw Error('Session ended'); };
 const targetAngle = () => state.sample === 'Si' ? 0 : Math.PI;
 const moving = () => Math.abs(state.sampleAngle - targetAngle()) > 1e-9;
 function stop(message) {
  state.running = false;
  if (!latent?.exposure) { latent = null; state.filmStage = 'fresh'; }
  else state.filmStage = 'exposed';
  state.message = message;
 }
 function turn(id, turns) {
  active(); number(turns, -20, 20, 'turns');
  if (id === 'cursor') {
   state.carriage = quantize(clamp(state.carriage + turns * F.carriagePitch, -F.carriageLimit, F.carriageLimit), .01);
   state.winding.cursor = state.carriage / F.carriagePitch;
  } else if (id === 'zero') {
   state.zero = quantize(clamp(state.zero + turns * F.zeroPitch, F.zeroMin, F.zeroMax), .01);
   state.winding.zero = state.zero / F.zeroPitch;
  } else if (id === 'scale') {
   state.scaleIndex = clamp(Math.round(state.scaleIndex + turns), 0, F.magnifications.length - 1);
   state.winding.scale = state.scaleIndex;
  } else if (id === 'exposure') {
   if (state.running || state.processing) return false;
   state.exposure = quantize(clamp(state.exposure + turns * F.exposurePitch, F.exposureMin, F.exposureMax), 1);
   state.winding.exposure = state.exposure / F.exposurePitch;
  } else return false;
  return true;
 }
 function press(id) {
  active();
  if (id === 'power') {
   state.power = !state.power; state.warmup = 0;
   if (state.running) stop('SHUTTER CLOSED / PARTIAL EXPOSURE');
   else if (!state.processing) state.message = state.power ? 'WARMING UP' : 'TUBE OFF';
  } else if (id === 'sample') {
   if (state.running || state.processing || moving()) return false;
   state.sample = state.sample === 'Si' ? 'FCC' : 'Si'; state.message = 'POSITIONING SAMPLE';
  } else if (id === 'run') {
   if (state.running) { stop('EXPOSURE STOPPED'); return true; }
   if (state.processing || moving()) { state.message = 'WAIT: MECHANISM BUSY'; return false; }
   if (latent) { state.message = 'DEVELOP EXPOSED FILM FIRST'; return false; }
   if (!state.power || state.warmup < F.warmupSeconds) { state.message = 'WAIT: TUBE NOT READY'; return false; }
   latent = {sample: state.sample, radius: F.radius, origin, flux, shrink:filmShrink,
    lines: powderCones(state.sample, lattice), exposure: 0, development: 0};
   state.filmNumber++; state.running = true; state.exposedSeconds = 0;
   state.filmStage = 'exposing'; state.message = 'EXPOSING / SHUTTER OPEN';
  } else if (id === 'process') {
   if (state.running || state.processing || !latent?.exposure) return false;
   state.processing = true; state.processSeconds = 0; state.filmStage = 'developing';
   state.message = 'DEVELOPING / LIGHT-TIGHT';
  } else return false;
  return true;
 }
 function advance(seconds) {
  active(); number(seconds, 0, 120, 'seconds'); state.t += seconds;
  if (state.power) {
   state.warmup = Math.min(F.warmupSeconds, state.warmup + seconds);
   if (state.warmup === F.warmupSeconds && ['WARMING UP', 'WAIT: TUBE NOT READY'].includes(state.message))
    state.message = 'READY / SHIELD LOCKED';
  }
  if (moving()) {
   const delta = targetAngle() - state.sampleAngle;
   state.sampleAngle += Math.sign(delta) * Math.min(Math.abs(delta), F.sampleSpeed * seconds);
   if (!moving()) state.message = 'SAMPLE ' + state.sample + ' / LOCKED';
  }
  if (state.running) {
   latent.exposure = Math.min(state.exposure, quantize(latent.exposure + seconds, 1e-9));
   state.exposedSeconds = latent.exposure;
   if (latent.exposure >= state.exposure) stop('EXPOSED / DEVELOP FILM');
  }
  if (state.processing) {
   state.processSeconds = Math.min(F.developmentSeconds, quantize(state.processSeconds + seconds, 1e-9));
   latent.development = state.processSeconds;
   if (state.processSeconds === F.developmentSeconds) {
    memory = latent; latent = null; cache = null;
    state.storedFilmNumber = state.filmNumber; state.processing = false;
    state.filmStage = 'empty'; state.message = 'FILM IN VIEWER';
   }
  }
 }
 function read() {
  alive();
  const key = [state.storedFilmNumber, state.carriage, state.zero, state.scaleIndex].join('/');
  if (memory && (!cache || cacheKey !== key)) {
   cache = filmRaster(memory, state.carriage, state.zero, F.magnifications[state.scaleIndex]); cacheKey = key;
  }
  return {power: state.power, ready: state.power && state.warmup >= F.warmupSeconds,
   sample: state.sample, sampleMoving: moving(), exposure: state.exposure,
   exposedSeconds: state.exposedSeconds, processSeconds: state.processSeconds,
   running: state.running, processing: state.processing, filmStage: state.filmStage,
   status: state.message, zero: state.zero, carriage: state.carriage,
   s: quantize(state.carriage + state.zero, .01), scaleIndex: state.scaleIndex,
   magnification: F.magnifications[state.scaleIndex],
   film: cache ? {...cache, grey: cache.grey.slice()} : null};
 }
 function answer(action) {
  active(); keys(action, ['action', 'lattice'], 'answer');
  if (action.action !== 'answer') throw Error('Invalid answer action');
  const submitted = number(action.lattice, -Number.MAX_VALUE, Number.MAX_VALUE, 'lattice');
  const correct = Math.abs(submitted - lattice) <= XRAY.latticeTolerance;
  state.result = {correct, submitted: {lattice: submitted}, checks: {lattice: correct}};
  state.phase = correct ? 'success' : 'failed'; return structuredClone(state.result);
 }
 return {state, turn, press, advance, read, answer,
  destroy() { destroyed = true; latent = memory = cache = null; }};
}
