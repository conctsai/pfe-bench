import {keys, number} from '../shared/validate.js';
import {createWorld as createMechanicalWorld} from './world.js';
import {VIDEO, OPTICS, PLANE_CALIBRATION, cursorPixel} from './video-geometry.js';

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

export function createVideoWorld(config) {
  const instrument = keys(config.instrument ?? {}, ['variant'], 'instrument');
  if (instrument.variant !== 'video-tracking') throw Error('Invalid video variant');
  // Reuse the released mechanics, initial validation and unchanged verifier.
  // The specimen remains in that world's closure, never in recorder state.
  const mechanical = createMechanicalWorld({...config, instrument: {type: 'timer'}});
  const state = mechanical.state;
  state.instrument = 'video-tracking';
  state.variant = 'video-tracking';
  state.gates = []; // No invisible photogates or photogate measurements.
  state.air = {enabled: false, supplyGaugeKPa: 0, gapMM: 0};
  Object.assign(state.model, {
    name: 'guided-wheel-carts / unilateral-Hooke-launcher',
    directionDetection: 'signed displacement of calibrated video markers',
    wheelRadiusMM: VIDEO.wheelRadiusMM,
    wheelRotationalInertia: 'negligible',
    journalRadiusMM: VIDEO.journalRadiusMM,
    rollingResistanceCoefficient: VIDEO.journalFrictionCoefficient.map(mu =>
      mu * VIDEO.journalRadiusMM / VIDEO.wheelRadiusMM),
    magneticDampingNSpM: [...VIDEO.magneticDampingNSpM],
    longitudinalForce: 'Coulomb journal torque plus calibrated linear magnetic drag; static hold',
    manualTransport: 'zero simulated duration; recording stops before hand transport',
  });
  delete state.model.longitudinalDragN; // No false zero-drag claim in this branch.
  state.diagnostics.journalWorkJ = 0;
  state.diagnostics.velocityZeroEvents = 0;
  Object.assign(state.controls, {
    record: 'record', previous: 'previous', next: 'next', frame: 'frame',
    framesPerClockwiseTurn: VIDEO.framesPerTurn,
    cursorX: 'cursor-x', cursorPixelsPerClockwiseTurn: VIDEO.cursorPixelsPerTurn,
  });
  const recorder = state.recorder = {
    mode: 'live', startS: null, frames: [], selected: 0, cursor: 0,
    full: false, fps: VIDEO.fps,
    imageCursor: {u: 960, v: 540}, // independent of both carts; never tracks them
  };
  let destroyed = false;

  function active() {
    if (destroyed) throw Error('World destroyed');
    if (state.phase !== 'active') return false;
    if ((state.execution.actionBudget != null && state.action_index > state.execution.actionBudget)) {
      state.phase = 'failed';
      state.result = {success: false, reason: 'action-budget'};
      return false;
    }
    return true;
  }

  function capture() {
    // Capture only at the actual simulation clock, after mechanical advance.
    // Store immutable numeric poses, not extrapolations or inferred velocities.
    recorder.frames.push({
      index: recorder.frames.length,
      timeS: state.timeS - recorder.startS,
      xA: state.carts[0].x,
      xB: state.carts[1].x,
      launch: {
        padX: state.launch.padX, padY: state.launch.padY,
        compressionMM: state.launch.compressionMM,
      },
    });
    recorder.cursor = recorder.selected = recorder.frames.length - 1;
    if (recorder.frames.length === VIDEO.maxFrames) {
      recorder.full = true;
      recorder.mode = 'review';
    }
  }

  function stopRecording() {
    if (recorder.mode === 'recording') recorder.mode = 'review';
  }

  function select(position) {
    if (recorder.mode !== 'review' || !recorder.frames.length) return false;
    recorder.cursor = clamp(position, 0, recorder.frames.length - 1);
    recorder.selected = Math.round(recorder.cursor);
    return true;
  }

  function press(id) {
    if (!active()) return false;
    // The renderer encodes only the native pixel selected by a ray on the
    // visible screen. There are no cart-dependent hot spots or snapping.
    const point = typeof id === 'string' && /^image-point:(\d+):(\d+)$/.exec(id);
    if (point) {
      const u = Number(point[1]), v = Number(point[2]);
      if (u >= VIDEO.sensorWidth || v >= VIDEO.sensorHeight) return false;
      recorder.imageCursor = {u, v};
      return true;
    }
    if (id === 'record') {
      if (state.held) return false;
      if (recorder.mode === 'recording') stopRecording();
      else {
        recorder.mode = 'recording';
        recorder.startS = state.timeS;
        recorder.frames = [];
        recorder.full = false;
        capture();
      }
      return true;
    }
    if (id === 'reset') {
      // Electronics only. Never move carts, recock, reset time or stop motion.
      recorder.mode = 'live';
      recorder.startS = null;
      recorder.frames = [];
      recorder.cursor = recorder.selected = 0;
      recorder.full = false;
      return true;
    }
    if (id === 'previous') return select(recorder.selected - 1);
    if (id === 'next') return select(recorder.selected + 1);
    return mechanical.press(id);
  }

  function turn(id, turns) {
    if (!active()) return false;
    number(turns, -100, 100, 'turns');
    if (id === 'frame') return select(recorder.cursor + turns * VIDEO.framesPerTurn);
    if (id === 'cursor-x') {
      // Keep fractional encoder motion, round only the rendered pixel reading.
      recorder.imageCursor.u = clamp(recorder.imageCursor.u + turns * VIDEO.cursorPixelsPerTurn,
        0, VIDEO.sensorWidth - 1);
      return true;
    }
    return mechanical.turn(id, turns);
  }

  function advance(seconds) {
    if (!active()) return false;
    number(seconds, 0, 2, 'wait seconds');
    const end = state.timeS + seconds;
    while (recorder.mode === 'recording') {
      const deadline = recorder.startS + recorder.frames.length / VIDEO.fps;
      const clockRoundoff = 32 * Number.EPSILON * Math.max(1, Math.abs(end));
      if (deadline - end > clockRoundoff) break;
      // A sequence such as ten 0.1 s waits may end one ulp below 1 s.
      // Sample that real endpoint, without extending the requested wait.
      mechanical.advance(Math.max(0, Math.min(deadline, end) - state.timeS));
      capture();
    }
    // Reviewing/stepping frames never rewinds the physical world. Motion keeps
    // evolving on every wait, even after STOP or the recorder's capacity limit.
    mechanical.advance(Math.max(0, end - state.timeS));
    return true;
  }

  function pick(id) {
    if (!active()) return false;
    if (!state.held && state.carts.some(c => c.id === id)) stopRecording();
    return mechanical.pick(id);
  }

  function read() {
    if (destroyed) throw Error('World destroyed');
    const frame = recorder.frames[recorder.selected];
    const live = recorder.mode === 'live';
    return {
      instrument: 'video-tracking', mode: recorder.mode, full: recorder.full,
      frame: live ? null : frame.index,
      totalFrames: recorder.frames.length,
      timeS: Number((live ? state.timeS : frame.timeS).toFixed(3)),
      cursorUPX: cursorPixel(recorder.imageCursor.u, VIDEO.sensorWidth),
      cursorVPX: cursorPixel(recorder.imageCursor.v, VIDEO.sensorHeight),
      fps: VIDEO.fps,
      cursorQuantumPX: VIDEO.cursorQuantumPX,
      calibration: PLANE_CALIBRATION.map(p => ({...p})),
      calibrationPlaneZMM: VIDEO.markerZ,
      opticalCalibration: {...OPTICS},
      brakeCalibration: state.carts.map((c,i)=>({cart:c.label,
        massG:Math.round(c.massKg*1000),coefficientNSpM:Number(VIDEO.magneticDampingNSpM[i].toFixed(3))})), 
    };
  }

  return {
    ...mechanical, state, press, turn, advance, pick, read,
    destroy() { destroyed = true; mechanical.destroy(); },
  };
}
