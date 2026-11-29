import {common, keys, number} from '../shared/validate.js';
import {G} from './geometry.js';
import {
 clamp, quantize, motionPlan, acquisitionDelay, coherentMean
} from './physics.js';
import {DRIVE, speedForDrive, driveForInitialSpeed, turnDrive} from './drive-physics.js';
import {mixerHz} from './echo-transduction.js';
import {SAMPLER, turnSampleClock, captureQuadrature} from './sampled-readout.js';

export function createWorld(config) {
 const seed = common(config, G.taskId);
 const instrument = config.instrument === undefined ? {} : config.instrument;
 const initial = config.initial === undefined ? {} : config.initial;
 keys(instrument, ['variant', 'velocityReadout'], 'instrument');
 if (instrument.velocityReadout !== undefined &&
     !['encoder', 'position-time'].includes(instrument.velocityReadout))
  throw Error('Invalid instrument.velocityReadout');
 const variant = instrument.variant === undefined
  ? (seed % 2 ? 'receiver' : 'echo') : instrument.variant;
 if (!['receiver', 'echo'].includes(variant)) throw Error('Invalid variant');
 // The reflecting-plate fixture uses independent position/time metrology.
 // Explicit encoder fixtures retain the original calibrated-speed hardware.
 const positionTime = instrument.velocityReadout === 'position-time' ||
  (variant === 'echo' && instrument.velocityReadout === undefined);
 const heterodyne = positionTime && variant === 'echo';
 keys(initial, positionTime ? (variant === 'echo'
  ? ['x', 'drive', 'targetSpeed', 'direction'] : ['x', 'drive', 'direction']) :
  ['x', 'targetSpeed', 'direction'], 'initial');
 if (positionTime && initial.drive !== undefined && initial.targetSpeed !== undefined)
  throw Error('Use only one initial drive specification');

 const value = (key, fallback) =>
  initial[key] === undefined ? fallback : initial[key];
 const startX = number(value('x', G.initialX),
  G.initialXMin, G.initialXMax, 'initial.x');
 const initialDrive = positionTime && initial.targetSpeed !== undefined
  ? driveForInitialSpeed(initial.targetSpeed) : DRIVE.defaultV;
 const drive = positionTime ? number(value('drive', initialDrive),
  DRIVE.minV, DRIVE.maxV, 'initial.drive') : null;
 const speed = positionTime ? speedForDrive(drive) :
  number(value('targetSpeed', G.speedDefault),
   G.speedMin, G.speedMax, 'initial.targetSpeed');
 const direction = number(value('direction', 1), -1, 1, 'initial.direction');
 if (direction !== -1 && direction !== 1) throw Error('Invalid initial.direction');

 // Deterministic specimen generation; neither c nor acoustic timing history
 // is attached to state, exposed by read(), or included in the grade.
 let h = (seed ^ 0x9e3779b9) >>> 0;
 h = Math.imul(h ^ (h >>> 16), 0x21f0aaad);
 h = Math.imul(h ^ (h >>> 15), 0x735a2d97);
 h = (h ^ (h >>> 15)) >>> 0;
 const c = G.cMin + (G.cMax - G.cMin) * h / 4294967295;

 const state = {
  phase: 'active', action_index: 0, clicks: [], result: null,
  variant, t: 0, x: startX, v: 0, targetSpeed: speed,
  direction, running: false, frequencyHz: null, sampleSpeed: null,
  winding: {speed: (speed - G.speedMin) / G.speedPitch}
 };
 if (positionTime) {
  state.velocityReadout = 'position-time';
  state.drive = drive;
  state.winding.speed = (drive - DRIVE.minV) / DRIVE.voltsPerTurn;
 }
 if (heterodyne) {
  state.sampleHz = SAMPLER.defaultHz;
  state.winding.sampler = (state.sampleHz - SAMPLER.minHz) / SAMPLER.hzPerTurn;
  state.capture = null;
 }
 let steady = null, destroyed = false;

 function live() {
  if (destroyed) throw Error('World destroyed');
  if (state.phase !== 'active') throw Error('Session ended');
 }

 function collect(duration, now) {
  if (!steady || steady.v !== state.v) {
   steady = {
    x0: state.x, v: state.v, t0: now, elapsed: 0, gates: 0,
    delay: acquisitionDelay(state.x, state.v, c, variant)
   };
  }
  steady.elapsed += duration;
  const count = Math.max(0,
   Math.floor((steady.elapsed - steady.delay + 1e-12) / G.gateS));
  if (count <= steady.gates) return;
  const end = steady.delay + count * G.gateS;
  const sample = coherentMean(steady, end - G.gateS, end, c, variant);
  if (heterodyne) {
   // The analog IF band feeds a real low-rate quadrature record. Both the
   // visible trace and baseband digit are determined by those ADC pairs.
   state.capture = mixerHz(sample.frequencyHz) === null ? null :
    captureQuadrature(steady, end - G.gateS, end, c, state.sampleHz);
   state.frequencyHz = state.capture?.frequencyHz ?? null;
  } else {
   // Receiver/explicit encoder fixtures retain their original RF input.
   state.frequencyHz = Number(
    quantize(sample.frequencyHz, G.frequencyResolution).toFixed(1));
  }
  state.sampleSpeed = Number(
   quantize(sample.sampleSpeed, G.encoderResolution).toFixed(3));
  steady.gates = count;
 }

 function turn(id, turns) {
  live();
  if (id === 'sampler' && heterodyne) {
   const old = state.sampleHz;
   state.sampleHz = turnSampleClock(old, turns);
   state.winding.sampler += (state.sampleHz - old) / SAMPLER.hzPerTurn;
   if (state.sampleHz !== old) {
    // A clock change invalidates only the acquisition, not position/time.
    state.capture = null; state.frequencyHz = null; state.sampleSpeed = null;
    steady = null;
   }
   return;
  }
  if (id !== 'speed') return;
  number(turns, -Number.MAX_VALUE, Number.MAX_VALUE, 'turns');
  if (positionTime) {
   const old = state.drive;
   state.drive = turnDrive(old, turns);
   state.targetSpeed = speedForDrive(state.drive);
   state.winding.speed += (state.drive - old) / DRIVE.voltsPerTurn;
   return;
  }
  const old = state.targetSpeed;
  state.targetSpeed = clamp(old + turns * G.speedPitch, G.speedMin, G.speedMax);
  state.winding.speed += (state.targetSpeed - old) / G.speedPitch;
 }

 function press(id) {
  live();
  if (id === 'run') {
   state.running = !state.running;
  } else if (id === 'direction') {
   if (!state.running && state.v === 0) state.direction *= -1;
  } else if (id === 'clear') {
   state.frequencyHz = null;
   state.sampleSpeed = null;
   if (heterodyne) state.capture = null;
   steady = null;
  }
 }

 function advance(seconds) {
  live();
  number(seconds, 0, Number.MAX_SAFE_INTEGER, 'seconds');
  const endTime = number(state.t + seconds, 0,
   Number.MAX_SAFE_INTEGER, 'model time');
  let remaining = seconds, events = 0;
  while (remaining > 0) {
   if (++events > 16) throw Error('Mechanical event convergence failure');
   const p = motionPlan(state);
   if (p.duration === Infinity) {
    // A stationary echo is the physical IF reference: f_RF=f_source. It is
    // sampled only after a complete settled round trip and full gate, just
    // like motion. Other fixtures retain their original moving-only latch.
    if (heterodyne && state.v === 0) collect(remaining, state.t + seconds - remaining);
    else steady = null;
    break;
   }
   const dt = Math.min(remaining, p.duration);
   if (dt > 0) {
    if (p.a === 0 && state.running && state.v !== 0)
     collect(dt, state.t + seconds - remaining);
    else steady = null;
    state.x += 1000 * (state.v * dt + .5 * p.a * dt * dt);
    state.v += p.a * dt;
   }

   if (dt === p.duration) {
    state.x = p.endX;
    state.v = p.endV;
    if (p.stop) {
     state.running = false;
     steady = null;
    }
   }
   // Only removes floating-point residue; braking determines all travel.
   state.x = clamp(state.x, G.xMin, G.xMax);
   remaining = Math.max(0, remaining - dt);
  }
  state.t = endTime;
 }

 function read() {
  if (positionTime) return {
   sourceHz: G.sourceHz, frequencyHz: state.frequencyHz,
   driveV: Number(state.drive.toFixed(2)), clockS: Number(state.t.toFixed(3)),
   ...(variant === 'echo' ? {
    // Native optical displacement counter. Same millimetres as the rendered
    // ruler; no differentiation, model speed or hidden motion trace exposed.
    positionMm: Number(state.x.toFixed(0)), sampleHz: state.sampleHz,
    direction: state.direction, motorOn: state.running
   } : {})
  };
  return {
   sourceHz: G.sourceHz,
   frequencyHz: state.frequencyHz,
   sampleSpeed: state.sampleSpeed
  };
 }

 function answer(action) {
  live();
  keys(action, ['action', 'c'], 'answer');
  if (action.action !== undefined && action.action !== 'answer')
   throw Error('Invalid answer action');
  const estimate = number(action.c,
   -Number.MAX_VALUE, Number.MAX_VALUE, 'c');
  const success = Math.abs(estimate - c) <= Math.max(3, .02 * c);
  state.result = {
   success, submitted: {c: estimate},
   tolerance: 'max(3 m/s, 2% of true sound speed)'
  };
  state.phase = success ? 'success' : 'failed';
  return structuredClone(state.result);
 }

 function destroy() {
  destroyed = true;
  steady = null;
 }

 return {state, turn, press, advance, read, answer, destroy};
}
