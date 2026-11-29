// thermal-expansion/physics.js

export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

function finite(x, name) {
  if (typeof x !== 'number' || !Number.isFinite(x)) {
    throw Error(`Invalid ${name}`);
  }
  return x;
}

function positive(x, name) {
  finite(x, name);
  if (!(x > 0)) throw Error(`Invalid ${name}`);
  return x;
}

function nonnegative(x, name) {
  finite(x, name);
  if (x < 0) throw Error(`Invalid ${name}`);
  return x;
}

/*
SI thermal parameters; the mechanical interface uses mm.

The heater has proportional, finite-power regulation:
  P = clamp(Kp (Tset - Tb), 0, Pmax).

This is intentionally not an ideal temperature setter. A loaded bath settles
slightly below the dial's reference, and the rod settles below the bath.
The experiment must use the rod thermometer, not the target dial.
*/
export function makeThermalModel({
  ambientC,
  L0mm,
  radiusMm = 5,
  volumetricHeatCapacityJPerM3K = 3.1e6,
  rodHeatCapacityJPerK,
  bathHeatCapacityJPerK = 560,
  bathRodConductanceWPerK = 8,
  rodAmbientConductanceWPerK = 0.12,
  bathAmbientConductanceWPerK = 0.9,
  heaterMaxW = 180,
  heaterGainWPerK = 25,
  thermometerTauS = 4,
  maxTargetC = 85,
}) {
  finite(ambientC, 'ambient temperature');
  positive(L0mm, 'reference length');
  positive(radiusMm, 'rod radius');
  positive(volumetricHeatCapacityJPerM3K, 'volumetric heat capacity');
  finite(maxTargetC, 'maximum target');
  if (maxTargetC <= ambientC) throw Error('Target range is empty');

  const volumeM3 =
    Math.PI * (radiusMm * 1e-3) ** 2 * (L0mm * 1e-3);

  return Object.freeze({
    ambientC,
    maxTargetC,
    bathC: positive(bathHeatCapacityJPerK, 'bath heat capacity'),
    rodC: positive(
      rodHeatCapacityJPerK ??
        volumeM3 * volumetricHeatCapacityJPerM3K,
      'rod heat capacity',
    ),
    Kbr: positive(bathRodConductanceWPerK, 'bath/rod conductance'),
    Kra: nonnegative(rodAmbientConductanceWPerK, 'rod loss conductance'),
    Kba: nonnegative(bathAmbientConductanceWPerK, 'bath loss conductance'),
    Pmax: positive(heaterMaxW, 'heater rating'),
    Kp: positive(heaterGainWPerK, 'heater gain'),
    tau: positive(thermometerTauS, 'thermometer time constant'),
  });
}

export function thermalState({
  bathC,
  rodC,
  thermometerC = rodC,
}) {
  return {
    bathC: finite(bathC, 'bath temperature'),
    rodC: finite(rodC, 'rod temperature'),
    thermometerC: finite(thermometerC, 'thermometer temperature'),
    electricalJ: 0,
    ambientJ: 0,
    bathToRodJ: 0,
  };
}

export function targetTemperatureC(m, control) {
  return m.ambientC +
    clamp(control.target01, 0, 1) * (m.maxTargetC - m.ambientC);
}

export function heaterPowerW(m, y, control) {
  if (!control.power) return 0;
  return clamp(
    m.Kp * (targetTemperatureC(m, control) - y.bathC),
    0,
    m.Pmax,
  );
}

/*
Cb dTb/dt = P - Kba(Tb-Ta) - Kbr(Tb-Tr)
Cr dTr/dt = Kbr(Tb-Tr) - Kra(Tr-Ta)
tau dTind/dt = Tr - Tind

The thermometer is a negligible-heat-capacity sensing element. Its lag does
not create or remove heat from the two physical thermal masses.
*/
export function thermalRates(m, y, control) {
  const P = heaterPowerW(m, y, control);
  const Qbr = m.Kbr * (y.bathC - y.rodC);
  const Qba = m.Kba * (y.bathC - m.ambientC);
  const Qra = m.Kra * (y.rodC - m.ambientC);

  return {
    bathC: (P - Qba - Qbr) / m.bathC,
    rodC: (Qbr - Qra) / m.rodC,
    thermometerC: (y.rodC - y.thermometerC) / m.tau,
    electricalJ: P,
    ambientJ: Qba + Qra,
    bathToRodJ: Qbr,
  };
}

const STATE_KEYS = [
  'bathC', 'rodC', 'thermometerC',
  'electricalJ', 'ambientJ', 'bathToRodJ',
];

function shifted(y, derivative, h) {
  const out = {};
  for (const k of STATE_KEYS) out[k] = y[k] + h * derivative[k];
  return out;
}

function rk4(m, y, control, h) {
  const a = thermalRates(m, y, control);
  const b = thermalRates(m, shifted(y, a, h / 2), control);
  const c = thermalRates(m, shifted(y, b, h / 2), control);
  const d = thermalRates(m, shifted(y, c, h), control);
  const out = {};

  for (const k of STATE_KEYS) {
    out[k] = y[k] + h * (a[k] + 2*b[k] + 2*c[k] + d[k]) / 6;
  }
  return out;
}

/*
Returns a new state; never clips physical temperatures or displacement.

Integrating the heat ledgers with the same RK stages preserves the linear
energy identity to floating-point accuracy, including heater saturation.
*/
export function advanceThermal(m, initial, control, seconds) {
  nonnegative(seconds, 'elapsed time');
  if (seconds > 86400) throw Error('Thermal integration interval too large');
  if (typeof control.power !== 'boolean') throw Error('Invalid power state');
  finite(control.target01, 'target setting');
  if (control.target01 < 0 || control.target01 > 1) {
    throw Error('Target setting outside stops');
  }

  if (seconds === 0) return {...initial};

  // Resolve all relevant rates, including any custom sanity-test model.
  const fastestRate = Math.max(
    (m.Kba + m.Kbr + m.Kp) / m.bathC,
    (m.Kbr + m.Kra) / m.rodC,
    1 / m.tau,
  );
  const maxStep = Math.min(0.1, 0.05 / fastestRate);
  const count = Math.ceil(seconds / maxStep);
  const h = seconds / count;

  let y = {...initial};
  for (let i = 0; i < count; i++) y = rk4(m, y, control, h);
  return y;
}

export function storedEnergyJ(m, y) {
  return m.bathC * (y.bathC - m.ambientC) +
    m.rodC * (y.rodC - m.ambientC);
}

/*
Analytical steady state, useful for developer audits only.
An insulated model with power off retains its initial total energy, so its
equilibrium cannot be determined without an initial state.
*/
export function steadyState(m, control) {
  const load = m.Kba + m.Kbr * m.Kra / (m.Kbr + m.Kra);

  if (load === 0) {
    if (!control.power) return null;
    const bathC = targetTemperatureC(m, control);
    return {bathC, rodC: bathC, thermometerC: bathC, heaterW: 0};
  }

  const referenceRise =
    targetTemperatureC(m, control) - m.ambientC;

  const bathRise = control.power
    ? Math.min(
        m.Kp * referenceRise / (m.Kp + load),
        m.Pmax / load,
      )
    : 0;

  const rodRise = m.Kbr * bathRise / (m.Kbr + m.Kra);
  return {
    bathC: m.ambientC + bathRise,
    rodC: m.ambientC + rodRise,
    thermometerC: m.ambientC + rodRise,
    heaterW: load * bathRise,
  };
}

export function expandedLengthMm(L0mm, alphaMicroPerK, rodC, referenceC) {
  return L0mm * (1 + alphaMicroPerK * 1e-6 * (rodC - referenceC));
}

/*
Unilateral contact against a spring-loaded probe.

The rod end is NEVER clamped to the probe's travel range. Travel exhaustion
is a mechanical incompatibility and must be reported, not disguised as a
flat gauge reading or a shortened rendered rod.
*/
export function probeContact({
  rodEndX,
  referenceEndX,
  preloadMm = 0.6,
  strokeMm = 3,
  springNPerMm = 0.12,
}) {
  finite(rodEndX, 'rod end');
  finite(referenceEndX, 'reference end');
  nonnegative(preloadMm, 'preload');
  positive(strokeMm, 'probe stroke');
  positive(springNPerMm, 'probe spring constant');

  if (preloadMm > strokeMm) throw Error('Preload exceeds probe stroke');

  const restX = referenceEndX - preloadMm;
  const demandMm = rodEndX - restX;

  if (demandMm > strokeMm + 1e-9) {
    throw Error('Probe travel exhausted: solid interference');
  }

  const compressionMm = Math.max(0, demandMm);
  const tipX = restX + compressionMm;
  const gapMm = Math.max(0, tipX - rodEndX);

  return {
    restX,
    tipX,
    contact: demandMm >= 0,
    gapMm,
    compressionMm,
    forceN: springNPerMm * compressionMm,
    remainingStrokeMm: strokeMm - compressionMm,
  };
}

/*
Gauge transfer:
  raw = native assembly offset + change in probe compression
  indicated = raw - bezelTurns * millimetresPerRevolution

On the mechanical gauge, turning zero rotates the SCALE, not the needle.
On the digital gauge, the bounded rotary bezel trims the electrical origin.
*/
export function gaugeReading({
  compressionMm,
  preloadMm,
  nativeOffsetMm,
  zeroTurns,
  mmPerTurn = 3.6,
  minMm = -0.5,
  maxMm = 2.5,
  startAngleRad = -150 * Math.PI / 180,
}) {
  const rawMm = nativeOffsetMm + compressionMm - preloadMm;
  const indicatedMm = rawMm - zeroTurns * mmPerTurn;

  return {
    rawMm,
    indicatedMm,
    needleAngleRad:
      startAngleRad + 2 * Math.PI * (rawMm - minMm) / mmPerTurn,
    scaleRotationRad: 2 * Math.PI * zeroTurns,
    withinScale: indicatedMm >= minMm && indicatedMm <= maxMm,
  };
}

export function quantize(value, increment) {
  const q = Math.round(value / increment) * increment;
  return Object.is(q, -0) ? 0 : q;
}
