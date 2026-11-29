// Exact lumped-element RC physics. No measurement/parameter-fitting helpers.

export const TASK = 'rc-transient';

export const SOURCE_RESISTANCE_OHM = 50;
export const CAPACITANCE_MIN_UF = 0.42;
export const CAPACITANCE_MAX_UF = 2.6;

export const RESISTANCES_OHM = Object.freeze([
  3300, 6800, 10000, 22000,
]);

export const TIMEBASE_MS_PER_DIV = Object.freeze([
  0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100,
]);

export const VOLTS_PER_DIV = Object.freeze([
  0.1, 0.2, 0.5, 1, 2,
]);

export const SAMPLE_COUNT = 1001;
export const MAX_WAIT_SECONDS = 2;

export const PHYSICAL_MODEL = Object.freeze({
  circuit:
    'Ideal Thevenin voltage source, 50 ohm output resistance, selected ' +
    'calibrated series resistor, ideal unknown capacitor to common ground.',
  equation:
    'dVc/dt = (U - Vc) / ((R + 50 ohm) * C); C is converted from uF to F.',
  source:
    'Drive is either 0 V or the configured 1..5 V amplitude. An ideal ' +
    'instantaneous step changes drive but leaves capacitor voltage continuous.',
  switching:
    'Resistance selection is instantaneous and leaves capacitor voltage ' +
    'continuous. Contacts select the nearest printed rotary position.',
  initialCondition:
    'Residual capacitor voltage is an explicit preparation condition. ' +
    'It need not equal the initial drive voltage.',
  omittedEffects:
    'No capacitor leakage, ESR, dielectric absorption, wire inductance, ' +
    'resistor tolerance, switch bounce, source slew, or noise.',
  probe:
    'Ideal infinite-impedance, zero-capacitance voltage probe across C.',
  acquisition:
    'Single-shot uniform voltage sampling, including both sweep endpoints. ' +
    'Ideal zero-aperture sampler; no amplitude quantization. Temporal samples ' +
    'and the finite rendered screen are the observable resolution limits.',
  ranges:
    'Timebase and voltage sensitivity are latched at each step trigger. ' +
    'Changing a range sets the next sweep; a held sweep retains its own labels.',
  displays:
    'Digital uses sample-and-hold steps. CRT uses straight phosphor segments ' +
    'between the same actual samples. Neither evaluates an analytic drawing curve.',
  clock:
    'Physical time advances only through advance(seconds). Controls and ' +
    'acquisition triggering are instantaneous events.',
});

/** Deterministic private initialization; no external entropy. */
export function seededRandom(seed) {
  let value = seed >>> 0;
  return function random() {
    value = (value + 0x6D2B79F5) >>> 0;
    let x = value;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function finite(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw Error('Invalid ' + name);
  }
  return value;
}

export function timeConstantSeconds(resistanceOhm, capacitanceUF) {
  finite(resistanceOhm, 'resistance');
  finite(capacitanceUF, 'capacitance');
  if (resistanceOhm <= 0 || capacitanceUF <= 0) {
    throw Error('RC parameters must be positive');
  }
  return (resistanceOhm + SOURCE_RESISTANCE_OHM) *
    capacitanceUF * 1e-6;
}

/**
 * Exact response during one constant-drive, constant-resistance interval.
 * expm1 avoids cancellation for very short intervals.
 */
export function integrateRC(
  initialVoltageV,
  driveVoltageV,
  elapsedSeconds,
  resistanceOhm,
  capacitanceUF,
) {
  finite(initialVoltageV, 'initial voltage');
  finite(driveVoltageV, 'drive voltage');
  finite(elapsedSeconds, 'elapsed time');
  if (elapsedSeconds < 0) throw Error('Negative elapsed time');

  const tau = timeConstantSeconds(resistanceOhm, capacitanceUF);
  return initialVoltageV +
    (driveVoltageV - initialVoltageV) *
    (-Math.expm1(-elapsedSeconds / tau));
}

/**
 * An interval anchor permits evaluation independent of wait partitioning.
 * A new anchor is installed only at an electrical event boundary.
 */
export function voltageOnSegment(segment, atSeconds, capacitanceUF) {
  return integrateRC(
    segment.startVoltageV,
    segment.driveVoltageV,
    atSeconds - segment.startTimeSeconds,
    segment.resistanceOhm,
    capacitanceUF,
  );
}

export function sampleOffsetSeconds(spanSeconds, index, count = SAMPLE_COUNT) {
  finite(spanSeconds, 'sweep span');
  if (
    spanSeconds <= 0 ||
    !Number.isInteger(count) ||
    count < 2 ||
    !Number.isInteger(index) ||
    index < 0 ||
    index >= count
  ) {
    throw Error('Invalid sample position');
  }

  // Both endpoints are exact relative to spanSeconds.
  return spanSeconds * (index / (count - 1));
}

export function capacitanceToleranceUF(capacitanceUF) {
  return Math.max(0.025, 0.06 * capacitanceUF);
}
