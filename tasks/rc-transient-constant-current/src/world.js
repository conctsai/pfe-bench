import {common, keys, number, integer} from '../shared/validate.js';
import {geometries} from './geometry.js';
import {
  TASK,
  PHYSICAL_MODEL,
  SOURCE_RESISTANCE_OHM,
  CAPACITANCE_MIN_UF,
  CAPACITANCE_MAX_UF,
  RESISTANCES_OHM,
  TIMEBASE_MS_PER_DIV,
  VOLTS_PER_DIV,
  SAMPLE_COUNT,
  MAX_WAIT_SECONDS,
  seededRandom,
  voltageOnSegment,
  sampleOffsetSeconds,
  capacitanceToleranceUF,
} from './physics.js';

const RANGES = {
  resistance: RESISTANCES_OHM,
  timebase: TIMEBASE_MS_PER_DIV,
  volts: VOLTS_PER_DIV,
};

const ROTARIES = {
  resistance: geometries.resistance,
  timebase: geometries.scope.controls.timebase,
  volts: geometries.scope.controls.volts,
};

function indexSetting(initial, name, range, fallback) {
  return initial[name] === undefined
    ? fallback
    : integer(initial[name], 0, range.length - 1, name);
}

function numericSetting(initial, name, lo, hi, fallback) {
  return initial[name] === undefined
    ? fallback
    : number(initial[name], lo, hi, name);
}

function knob(index) {
  return {
    index,
    // Position is measured in 30-degree contact pitches, not revolutions.
    // Ideal static friction allows a shaft to remain between printed positions.
    positionDetents: index,
  };
}

export function createWorld(config) {
  const seed = common(config, TASK);

  const instrumentConfig = config.instrument === undefined
    ? {}
    : config.instrument;
  keys(instrumentConfig, ['variant'], 'instrument');

  const variant = instrumentConfig.variant === undefined
    ? 'digital'
    : instrumentConfig.variant;
  if (variant !== 'digital' && variant !== 'crt') {
    throw Error('Invalid instrument variant');
  }

  const initial = config.initial === undefined ? {} : config.initial;
  keys(initial, [
    'resistanceIndex',
    'timebaseIndex',
    'voltsIndex',
    'sourceVoltageV',
    'driveHigh',
    'voltageV',
  ], 'initial');

  const resistanceIndex = indexSetting(
    initial, 'resistanceIndex', RESISTANCES_OHM, 1,
  );
  const timebaseIndex = indexSetting(
    initial, 'timebaseIndex', TIMEBASE_MS_PER_DIV, 5,
  );
  const voltsIndex = indexSetting(
    initial, 'voltsIndex', VOLTS_PER_DIV, 2,
  );
  const sourceVoltageV = numericSetting(
    initial, 'sourceVoltageV', 1, 5, 3,
  );

  const driveHigh = initial.driveHigh === undefined
    ? false
    : initial.driveHigh;
  if (typeof driveHigh !== 'boolean') {
    throw Error('Invalid driveHigh');
  }

  // Always consume both private draws, including when V0 is overridden.
  const random = seededRandom(seed);
  const capacitanceUF = CAPACITANCE_MIN_UF +
    (CAPACITANCE_MAX_UF - CAPACITANCE_MIN_UF) * random();
  const seededVoltageV = sourceVoltageV * random();
  const voltageV = numericSetting(
    initial, 'voltageV', 0, sourceVoltageV, seededVoltageV,
  );

  const state = {
    task: TASK,
    phase: 'active',
    clicks: [],
    action_index: 0,
    result: null,

    execution: {
      actionBudget: config.execution?.actionBudget ?? null,
    },

    instrument: {
      variant,
      sourceResistanceOhm: SOURCE_RESISTANCE_OHM,
      model: {...PHYSICAL_MODEL},
    },

    knobs: {
      resistance: knob(resistanceIndex),
      timebase: knob(timebaseIndex),
      volts: knob(voltsIndex),
    },

    source: {
      amplitudeV: sourceVoltageV,
      driveHigh,
    },

    // Private physical state. Never returned by read().
    physical: {
      timeSeconds: 0,
      voltageV,
      segment: {
        startTimeSeconds: 0,
        startVoltageV: voltageV,
        driveVoltageV: driveHigh ? sourceVoltageV : 0,
        resistanceOhm: RESISTANCES_OHM[resistanceIndex],
      },
    },

    scope: {
      captureSerial: 0,
      priorCapture: null,
      capture: null,
    },
  };

  let destroyed = false;

  function ensureLive() {
    if (destroyed) throw Error('World destroyed');
  }

  function selected(id) {
    return RANGES[id][state.knobs[id].index];
  }

  function failBudget() {
    state.phase = 'failed';
    state.result = {
      correct: false,
      reason: 'action_budget',
    };
  }

  // The shared wrapper owns action_index and clicks. Do not double-count them.
  function beginAction() {
    ensureLive();
    if (state.phase !== 'active') return false;
    if ((state.execution.actionBudget != null && state.action_index > state.execution.actionBudget)) {
      failBudget();
      return false;
    }
    return true;
  }

  function endAction() {
    if (
      state.phase === 'active' &&
      (state.execution.actionBudget != null && state.action_index >= state.execution.actionBudget)
    ) {
      failBudget();
    }
  }

  function anchorElectricalSegment() {
    const p = state.physical;
    p.segment = {
      startTimeSeconds: p.timeSeconds,
      startVoltageV: p.voltageV,
      driveVoltageV: state.source.driveHigh ? state.source.amplitudeV : 0,
      resistanceOhm: selected('resistance'),
    };
  }

  function triggerCapture() {
    const screen = geometries.scope.screen;
    const timebaseMsPerDiv = selected('timebase');
    const voltsPerDiv = selected('volts');
    const spanSeconds = screen.columns * timebaseMsPerDiv / 1000;
    const zero = screen.zeroDivisionsFromBottom;

    state.scope.captureSerial++;
    state.scope.priorCapture = state.scope.capture;
    state.scope.capture = {
      id: state.scope.captureSerial,
      status: 'acquiring',
      triggerTimeSeconds: state.physical.timeSeconds,
      triggerDirection: state.source.driveHigh ? 'rising' : 'falling',

      // Per-wave settings. These remain attached to this wave when knobs turn.
      timebaseMsPerDiv,
      voltsPerDiv,
      columns: screen.columns,
      rows: screen.rows,
      zeroDivisionsFromBottom: zero,
      voltageMinV: -zero * voltsPerDiv,
      voltageMaxV: (screen.rows - zero) * voltsPerDiv,

      spanSeconds,
      samplePeriodSeconds: spanSeconds / (SAMPLE_COUNT - 1),
      plannedSampleCount: SAMPLE_COUNT,
      nextSampleIndex: 1,
      exposedTimeSeconds: 0,

      rendering: state.instrument.variant === 'digital'
        ? 'sample-hold'
        : 'sample-polyline',

      // No future samples, fitted curves, asymptotes, or time-constant fields.
      // The trigger sample is the actual continuous capacitor voltage at t=0.
      samples: [{
        tSeconds: 0,
        voltageV: state.physical.voltageV,
      }],
    };
  }

  function turn(id, turns) {
    number(turns, -100, 100, 'turns');
    if (!beginAction()) return false;

    if (!Object.prototype.hasOwnProperty.call(RANGES, id)) {
      endAction();
      return false;
    }

    const k = state.knobs[id];
    const oldIndex = k.index;
    const maxPosition = RANGES[id].length - 1;

    // Clockwise positive, viewed facing this handle.
    // Hard stops prevent wrapping from the largest range to the smallest.
    k.positionDetents = Math.max(0, Math.min(
      maxPosition,
      k.positionDetents + turns * ROTARIES[id].detentsPerTurn,
    ));
    k.index = Math.floor(k.positionDetents + 0.5);

    if (id === 'resistance' && k.index !== oldIndex) {
      // No elapsed time and no capacitor-voltage discontinuity.
      anchorElectricalSegment();
    }

    // Scope range changes affect the next triggered acquisition only.
    endAction();
    return true;
  }

  function press(id) {
    if (!beginAction()) return false;

    if (id !== 'step') {
      endAction();
      return false;
    }

    state.source.driveHigh = !state.source.driveHigh;
    anchorElectricalSegment();
    triggerCapture();

    endAction();
    return true;
  }

  function advance(seconds) {
    number(seconds, 0, MAX_WAIT_SECONDS, 'seconds');
    if (!beginAction()) return false;

    const p = state.physical;
    const endTime = p.timeSeconds + seconds;
    const wave = state.scope.capture;

    if (wave && wave.status === 'acquiring') {
      while (wave.nextSampleIndex < wave.plannedSampleCount) {
        const offset = sampleOffsetSeconds(
          wave.spanSeconds,
          wave.nextSampleIndex,
          wave.plannedSampleCount,
        );
        const sampleTime = wave.triggerTimeSeconds + offset;

        // Never expose a sample whose physical acquisition time is in the future.
        if (sampleTime > endTime) break;

        wave.samples.push({
          tSeconds: offset,
          voltageV: voltageOnSegment(
            p.segment, sampleTime, capacitanceUF,
          ),
        });
        wave.nextSampleIndex++;
      }

      wave.exposedTimeSeconds = Math.min(
        wave.spanSeconds,
        Math.max(0, endTime - wave.triggerTimeSeconds),
      );

      if (wave.nextSampleIndex === wave.plannedSampleCount) {
        wave.status = 'held';
        wave.exposedTimeSeconds = wave.spanSeconds;
      }
    }

    // Physical evolution continues even when no sweep is armed or a sweep is held.
    p.voltageV = voltageOnSegment(p.segment, endTime, capacitanceUF);
    p.timeSeconds = endTime;

    endAction();
    return true;
  }

  /**
   * Private chart/data-equivalent access.
   * No C, instantaneous uncaptured voltage, fitted parameter, electrical
   * segment, future sample, or off-screen voltage magnitude is exposed.
   */
  function read() {
    ensureLive();

    const wave = state.scope.capture;
    const panel = {
      variant: state.instrument.variant,
      resistanceOhm: selected('resistance'),
      sourceResistanceOhm: SOURCE_RESISTANCE_OHM,
      sourceAmplitudeV: state.source.amplitudeV,
      driveHigh: state.source.driveHigh,
      selectedTimebaseMsPerDiv: selected('timebase'),
      selectedVoltsPerDiv: selected('volts'),
    };

    if (!wave) return {panel, chart: null};

    return {
      panel,
      chart: {
        id: wave.id,
        status: wave.status,
        trigger: wave.triggerDirection,
        rendering: wave.rendering,
        columns: wave.columns,
        rows: wave.rows,
        zeroDivisionsFromBottom: wave.zeroDivisionsFromBottom,
        timebaseMsPerDiv: wave.timebaseMsPerDiv,
        voltsPerDiv: wave.voltsPerDiv,
        voltageMinV: wave.voltageMinV,
        voltageMaxV: wave.voltageMaxV,
        spanSeconds: wave.spanSeconds,
        samplePeriodSeconds: wave.samplePeriodSeconds,
        exposedTimeSeconds: wave.exposedTimeSeconds,

        samples: wave.samples.map(sample => {
          const clip = sample.voltageV < wave.voltageMinV
            ? 'below'
            : sample.voltageV > wave.voltageMaxV
              ? 'above'
              : null;

          return {
            tSeconds: sample.tSeconds,
            voltageV: clip === null ? sample.voltageV : null,
            clip,
          };
        }),
      },
    };
  }

  function answer(action) {
    keys(action, ['action', 'C'], 'answer');
    if (action.action !== undefined && action.action !== 'answer') {
      throw Error('Invalid answer action');
    }
    const submitted = number(action.C, 0, 1e6, 'C');

    if (!beginAction()) return false;

    const errorUF = Math.abs(submitted - capacitanceUF);
    const toleranceUF = capacitanceToleranceUF(
      capacitanceUF,
    );
    const correct = errorUF <= toleranceUF;

    state.phase = correct ? 'success' : 'failed';
    state.result = {
      correct,
      submitted: {C: submitted},
    };
    return correct;
  }

  function destroy() {
    destroyed = true;
  }

  return {
    state,
    turn,
    press,
    advance,
    read,
    answer,
    destroy,
  };
}
