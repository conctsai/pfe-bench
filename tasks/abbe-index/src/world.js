import {common, keys, number} from '../shared/validate.js';
import {G} from './geometry.js';
import {instrumentField, clamp, meterReading} from './physics.js';
import {advanceAngleDrive, outputToDriveTurns, DRIVE_INPUT_MIN} from './drive.js';

const TASK_ID = 'abbe-index';

function randomSource(seed) {
 let s = seed >>> 0;
 return () => {
  s = (s + 0x6D2B79F5) >>> 0;
  let x = Math.imul(s ^ (s >>> 15), s | 1);
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
 };
}

function boolean(value, name) {
 if (typeof value !== 'boolean') throw Error('Invalid ' + name);
 return value;
}

export function createWorld(config) {
 const seed = common(config, TASK_ID);
 const instrument = keys(config.instrument ?? {}, ['variant'], 'instrument');
 const initial = keys(
  config.initial ?? {}, ['thetaDeg', 'focus', 'power'], 'initial'
 );
 if (
  instrument.variant !== undefined &&
  !['scale', 'encoder'].includes(instrument.variant)
 ) throw Error('Invalid variant');

 // Both golden seeds select different instruments by default.
 // An explicit instrument.variant always takes precedence.
 const variant = instrument.variant ?? (seed % 2 ? 'scale' : 'encoder');
 const random = randomSource(seed);

 // Physical target stays closure-private. Initial overrides never reseed it.
 const sampleIndex = 1.32 + .25 * random();
 const defaultTheta = 55 + 10 * random();
 const focusDraw = 2 * random() - 1;
 // Same third draw, same mechanical stroke; start away from the image plane.
 // No additional RNG draw or sample-dependent optical correction is used.
 const defaultFocus = (focusDraw < 0 ? -1 : 1) * (.78 + .18 * Math.abs(focusDraw));

 const thetaDeg = initial.thetaDeg === undefined ? defaultTheta :
  number(initial.thetaDeg, G.thetaMin, G.thetaMax, 'thetaDeg');
 const focus = initial.focus === undefined ? defaultFocus :
  number(initial.focus, G.focusMin, G.focusMax, 'focus');
 const power = initial.power === undefined ? false :
  boolean(initial.power, 'power');

 const state = {
  phase: 'active',
  action_index: 0,
  clicks: [],
  result: null,
  variant,
  t: 0,
  thetaDeg,
  driveInputTurns: outputToDriveTurns(thetaDeg), // initially unstrained; no RNG draw
  focus,
  power,
  cellMm: 0,                    // S: same sealed specimen remains in its lane
  zeroMm: .90,                  // recoverable service alignment, no RNG draw
  rollDeg: 18,                  // recoverable out-of-plane cradle orientation
  pattern: new Array(G.patternSamples ** 2).fill(0),
  // Absolute spindle turns from the corresponding lower mechanical stop.
  winding: {
   angle: outputToDriveTurns(thetaDeg) - DRIVE_INPUT_MIN,
   focus: (focus - G.focusMin) / G.focusPitch,
   cell: 0,
   zero: (.90 - G.zeroMinMm) / G.zeroPitchMm,
   roll: (18 - G.rollMinDeg) / G.rollPitchDeg
  }
 };

 let destroyed = false;
 function live() {
  if (destroyed) throw Error('World destroyed');
 }
 function active() {
  live();
  if (state.phase !== 'active') throw Error('Session ended');
 }
 function updateField() {
  instrumentField(sampleIndex, state, state.pattern);
 }

 const drives = {
  angle: ['thetaDeg', G.thetaPitch, G.thetaMin, G.thetaMax],
  focus: ['focus', G.focusPitch, G.focusMin, G.focusMax],
  cell: ['cellMm', G.selectorPitchMm, G.selectorMinMm, G.selectorMaxMm],
  zero: ['zeroMm', G.zeroPitchMm, G.zeroMinMm, G.zeroMaxMm],
  roll: ['rollDeg', G.rollPitchDeg, G.rollMinDeg, G.rollMaxDeg]
 };
 function turn(id, turns) {
  active();
  number(turns, -Number.MAX_VALUE, Number.MAX_VALUE, 'turns');
  if (!Object.hasOwn(drives, id)) return;
  if (id === 'angle') {
   const moved=advanceAngleDrive(state.driveInputTurns,state.thetaDeg,turns);
   state.driveInputTurns=moved.input;
   state.thetaDeg=moved.output;
   state.winding.angle=moved.input-DRIVE_INPUT_MIN;
   updateField();return;
  }
  const [field, pitch, lo, hi] = drives[id];

  // Clip before multiplication: finite requests cannot overflow.
  // Positive turns are clockwise and increase the calibrated coordinate.
  const effective = clamp(
   turns, (lo - state[field]) / pitch, (hi - state[field]) / pitch
  );
  state[field] = clamp(state[field] + pitch * effective, lo, hi);
  state.winding[id] = (state[field] - lo) / pitch;
  updateField();
 }

 function press(id) {
  active();
  if (id !== 'power') return;
  state.power = !state.power;
  updateField();
 }

 function advance(seconds) {
  active();
  number(seconds, 0, Number.MAX_SAFE_INTEGER - state.t, 'seconds');
  state.t += seconds;
  // Geometrical optics and the ideal relay are quasistatic.
  // Waiting advances model time, not a scripted measurement trajectory.
 }

 function read() {
  live();
  return meterReading(state);
 }

 function answer(action) {
  active();
  keys(action, ['action', 'n'], 'answer');
  if (action.action !== undefined && action.action !== 'answer') {
   throw Error('Invalid answer action');
  }
  const submitted = number(
   action.n, -Number.MAX_VALUE, Number.MAX_VALUE, 'n'
  );
  const correct = Math.abs(submitted - sampleIndex) <= G.answerTolerance;
  state.result = {
   correct,
   submitted: {n: submitted},
   tolerance: G.answerTolerance
  };
  state.phase = correct ? 'success' : 'failed';
  return structuredClone(state.result);
 }

 function destroy() {
  destroyed = true;
 }

 updateField();
 return {state, turn, press, advance, read, answer, destroy};
}
