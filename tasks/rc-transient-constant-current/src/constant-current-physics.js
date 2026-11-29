// Charge-conserving CC/CV source, reverse blocking and an isolated reset path.
// No capacitance fitting or acquisition drawing code lives here.
export const CC = Object.freeze({
  currentMinUA: 0, currentMaxUA: 20, currentPerTurnUA: 2,
  complianceMinV: 2, complianceMaxV: 8, compliancePerTurnV: 1,
  // Regulator's finite pass-path resistance in compliance, including the
  // independently sensed 2 kohm series microammeter burden.
  passOhm: 18000, shuntOhm: 2000,
  timebasesSeconds: Object.freeze([.02, .05, .1, .2, .5, 1]),
  voltsPerDiv: Object.freeze([.2, .5, 1, 2]),
  sampleCount: 1001, columns: 10, rows: 6,
  voltageResolutionV: .001, currentResolutionUA: .001,
  currentFullScaleUA: 25,
  cursorSamplesPerTurn: 100,
  rangeDetentsPerTurn: 12,
  modeDetentsPerTurn: 8, contactHalfWidth: .16,
  buttonTravelMm: 2.2, buttonReturnSeconds: .065,
});

export const CC_MODEL = Object.freeze({
  circuit: 'Unipolar regulated current source, blocking output, 2 kohm series current shunt, unknown capacitor and high impedance voltage logger. Interlocked source/reset contacts.',
  equation: 'C dV/dt = Isource - Ireset - V/Rleak. In CHARGE: Isource = min(Iprogram, max(0, (Vlimit - V)/20000 ohm)); in RESET: Isource = 0 and Ireset = V/Rdump. In HOLD both external currents are zero while the parallel leakage branch drains stored charge.',
  compliance: 'The source regulates current below its voltage headroom knee, then approaches its finite compliance voltage with the pass path and meter burden. It cannot sink charge from an overcharged capacitor.',
  reset: 'A safety dump resistor is inside the sample/reset module, not a calibrated time-constant standard. The source is mechanically disconnected before reset makes.',
  controls: 'Bounded multi-turn current and compliance pots. Three-position break-before-make selector; between contact lands both branches are open. Events preserve capacitor voltage.',
  acquisition: '1001 uniform paired V/I samples per single sweep, exposed only after their timestamps. 1 mV and 1 nA digitization. Range labels are latched with each sweep. Cursors select actual stored samples.',
  meters: 'Independent series shunt current measurement, not the current setpoint. Live digits and captured current come from that same branch current; ideal settled high-impedance voltage buffer.',
  clock: 'Only wait advances physical time. Manual knob turns and full push-button strokes are events. The acquisition button returns on its spring in physical time.',
  omissions: 'Parallel ohmic insulation leakage is retained; dielectric absorption and ESR are omitted. Negligible input loading, ADC aperture and current-loop settling; no random noise. Compliance pass-path resistance and meter burden are retained.',
});

function finite(x, name) {
  if (!Number.isFinite(x)) throw Error('Invalid ' + name);
  return x;
}
export function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
export function digitize(x, step) {
  const n = Math.round(x / step) * step;
  return Object.is(n, -0) ? 0 : n;
}

export function selectorContact(position) {
  finite(position, 'selector position');
  if (Math.abs(position) <= CC.contactHalfWidth) return 'reset';
  if (Math.abs(position - 2) <= CC.contactHalfWidth) return 'charge';
  return 'hold';
}

export function branchCurrents(voltageV, segment, device) {
  finite(voltageV, 'capacitor voltage');
  let sourceA = 0, resetA = 0;
  if (segment.contact === 'charge') {
    sourceA = Math.min(segment.programCurrentA,
      Math.max(0, (segment.complianceV - voltageV) / (CC.passOhm + CC.shuntOhm)));
  } else if (segment.contact === 'reset') {
    resetA = voltageV / device.resetOhm;
  }
  return {sourceA, resetA, leakageA: voltageV / (device.leakageOhm ?? Infinity)};
}

/** Exact propagation of one unchanged contact/program interval, with branch
 * charge integrals. The source knee is an event, not an arbitrary time step. */
export function integrateCurrentSource(initialV, seconds, segment, device) {
  finite(initialV, 'initial voltage');
  finite(seconds, 'elapsed seconds');
  if (seconds < 0) throw Error('Negative elapsed time');
  const C = finite(device.capacitanceUF, 'capacitance') * 1e-6;
  if (C <= 0 || !Number.isFinite(device.resetOhm) || device.resetOhm <= 0) {
    throw Error('Non-positive circuit element');
  }
  const I = finite(segment.programCurrentA, 'programmed current');
  const limit = finite(segment.complianceV, 'compliance voltage');
  if (I < 0 || limit <= 0 || !['charge', 'hold', 'reset'].includes(segment.contact)) {
    throw Error('Invalid source interval');
  }
  const G = 1 / (device.leakageOhm ?? Infinity);
  if (!(G >= 0) || !Number.isFinite(G)) throw Error('Invalid leakage resistance');
  let voltageV = initialV, sourceChargeC = 0, resetChargeC = 0, leakageChargeC = 0;
  function interval(duration, driveA, conductance, sourceConductance = 0) {
    if (!(duration > 0)) return;
    const total = conductance + G, start = voltageV;
    let voltageIntegral;
    if (total === 0) {
      voltageV = start + driveA * duration / C;
      voltageIntegral = (start + voltageV) * duration / 2;
    } else {
      const tau = C / total, equilibrium = driveA / total;
      const fraction = -Math.expm1(-duration / tau);
      voltageV = start + (equilibrium - start) * fraction;
      voltageIntegral = equilibrium * duration + (start - equilibrium) * tau * fraction;
    }
    leakageChargeC += G * voltageIntegral;
    if (segment.contact === 'reset') resetChargeC += voltageIntegral / device.resetOhm;
    else if (segment.contact === 'charge') sourceChargeC += driveA * duration - sourceConductance * voltageIntegral;
  }
  if (segment.contact === 'reset') interval(seconds, 0, 1 / device.resetOhm);
  else if (segment.contact === 'hold' || I === 0) interval(seconds, 0, 0);
  else {
    const R = CC.passOhm + CC.shuntOhm, kneeV = limit - I * R;
    let remaining = seconds;
    // Reverse blocking is physical: only leakage can discharge a voltage above compliance.
    if (voltageV > limit) {
      const cross = G > 0 ? C / G * Math.log(voltageV / limit) : Infinity;
      const elapsed = Math.min(remaining, cross);
      interval(elapsed, 0, 0); remaining -= elapsed;
    }
    if (remaining > 0 && voltageV < kneeV) {
      const equilibrium = G > 0 ? I / G : Infinity;
      const cross = equilibrium > kneeV ? G > 0
        ? -C / G * Math.log((equilibrium - kneeV) / (equilibrium - voltageV))
        : (kneeV - voltageV) * C / I : Infinity;
      const elapsed = Math.min(remaining, Math.max(0, cross));
      interval(elapsed, I, 0); remaining -= elapsed;
    }
    if (remaining > 0 && voltageV <= limit) interval(remaining, limit / R, 1 / R, 1 / R);
  }
  return {voltageV, sourceChargeC, resetChargeC, leakageChargeC,
    ...branchCurrents(voltageV, segment, device)};
}

export function evaluateSegment(segment, timeSeconds, device) {
  return integrateCurrentSource(segment.startVoltageV,
    timeSeconds - segment.startTimeSeconds, segment, device);
}

export function buttonDepthMm(pressedAtSeconds, timeSeconds) {
  if (pressedAtSeconds === null) return 0;
  return CC.buttonTravelMm * Math.exp(-Math.max(0, timeSeconds - pressedAtSeconds) / CC.buttonReturnSeconds);
}
