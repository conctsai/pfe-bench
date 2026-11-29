import {CC, branchCurrents, digitize} from './constant-current-physics.js';

export const METROLOGY = Object.freeze({
  absorptionOhm: 330000, polarizationInputOhm: 20000000,
  probeOhm: Object.freeze([2000000, 20000000]),
  probeUF: Object.freeze([.22, .0022]),
  sheetOhmPerSquare: 6000000, stripWidthMm: 15,
  stripCubicUAperV3at15mm: .018,
  guardMinMm: 3, guardMaxMm: 65,
  calibrationV: 5, calibrationShuntOhm: 625000,
  standardUF: .47, standardLeakageOhm: 50000000,
  clockHz: 1, routes: Object.freeze(['DUT', 'ZERO', 'REF V', 'REF P', 'REF I', 'REF MIX', 'CLOCK']),
});

export function loading(probeRange, guardGapMm) {
  return {probeG: 1 / METROLOGY.probeOhm[probeRange],
    probeUF: METROLOGY.probeUF[probeRange],
    guardG: METROLOGY.stripWidthMm / (METROLOGY.sheetOhmPerSquare * guardGapMm),
    guardCubicAperV3: METROLOGY.stripCubicUAperV3at15mm * 1e-6 *
      (METROLOGY.stripWidthMm / 15) * (15 / guardGapMm) ** 3};
}

function linearInterval(v, p, seconds, drive, extraG, segment, device) {
  const C = (device.capacitanceUF + segment.probeUF) * 1e-6;
  const Ca = device.absorptionUF * 1e-6, ga = 1 / METROLOGY.absorptionOhm;
  const gp = 1 / METROLOGY.polarizationInputOhm;
  const g = 1 / device.leakageOhm + segment.probeG + segment.guardG;
  const a = -(g + extraG + ga) / C, b = ga / C;
  const c = ga / Ca, d = -(ga + gp) / Ca;
  const equilibriumV = drive / (g + extraG + gp / (1 + gp / ga));
  const equilibriumP = equilibriumV / (1 + gp / ga);
  const center = (a + d) / 2, radius = Math.sqrt((a - d) ** 2 / 4 + b * c);
  const e1 = Math.exp((center + radius) * seconds);
  const e2 = Math.exp((center - radius) * seconds);
  const average = (e1 + e2) / 2, difference = (e1 - e2) / (2 * radius);
  const x = v - equilibriumV, y = p - equilibriumP;
  const voltageV = equilibriumV + average * x + difference * ((a - center) * x + b * y);
  const polarizationV = equilibriumP + average * y + difference * (c * x + (d - center) * y);
  // Integrating the two coupled KCL equations gives the voltage integrals
  // without quadrature or loss of charge at an electrical event.
  const u = voltageV - v - drive * seconds / C, w = polarizationV - p;
  const determinant = a * d - b * c;
  const integralV = (d * u - b * w) / determinant;
  const integralP = (-c * u + a * w) / determinant;
  const sourceChargeC = segment.contact === 'charge' ? drive * seconds - extraG * integralV : 0;
  const resetChargeC = segment.contact === 'reset' ? extraG * integralV : 0;
  return {voltageV, polarizationV, sourceChargeC, resetChargeC,
    leakageChargeC: integralV / device.leakageOhm,
    inputChargeC: segment.probeG * integralV + segment.probeUF * 1e-6 * (voltageV - v),
    guardChargeC: segment.guardG * integralV,
    absorptionChargeC: ga * (integralV - integralP),
    polarizationInputChargeC: gp * integralP};
}

export function integratePolarized(v, p, seconds, segment, device) {
  if (!(seconds >= 0) || !Number.isFinite(seconds)) throw Error('Invalid polarized interval');
  const result = {voltageV: v, polarizationV: p, sourceChargeC: 0, resetChargeC: 0,
    leakageChargeC: 0, inputChargeC: 0, guardChargeC: 0, absorptionChargeC: 0,
    polarizationInputChargeC: 0};
  const R = CC.passOhm + CC.shuntOhm, knee = segment.complianceV - segment.programCurrentA * R;
  function regime(voltage) {
    if (segment.contact === 'reset') return [0, 1 / device.resetOhm, null, null];
    if (segment.contact !== 'charge' || segment.programCurrentA === 0) return [0, 0, null, null];
    if (voltage > segment.complianceV) return [0, 0, segment.complianceV, null];
    if (voltage < knee) return [segment.programCurrentA, 0, null, knee];
    return [segment.complianceV / R, 1 / R, knee, segment.complianceV];
  }
  let left = seconds;
  while (left > 1e-14) {
    const [drive, g, lo, hi] = regime(result.voltageV);
    // Small event brackets also cover nonmonotonic polarization rebound.
    let h = Math.min(left, .01);
    let next = linearInterval(result.voltageV, result.polarizationV, h, drive, g, segment, device);
    const boundary = lo !== null && next.voltageV < lo - 1e-12 ? lo
      : hi !== null && next.voltageV > hi + 1e-12 ? hi : null;
    if (boundary !== null) {
      let l = 0, r = h;
      for (let k = 0; k < 42; k++) {
        const mid = (l + r) / 2;
        const trial = linearInterval(result.voltageV, result.polarizationV, mid, drive, g, segment, device);
        if ((trial.voltageV - boundary) * (result.voltageV - boundary) > 0) l = mid;
        else r = mid;
      }
      h = Math.max(r, 1e-12);
      next = linearInterval(result.voltageV, result.polarizationV, h, drive, g, segment, device);
      // Select the outgoing contact regime, not the regime being left.
      next.voltageV = boundary + Math.sign(next.voltageV - result.voltageV) * 2e-12;
    }
    for (const key of Object.keys(result)) {
      if (key.endsWith('ChargeC')) result[key] += next[key];
      else result[key] = next[key];
    }
    left -= h;
  }
  return {...result, ...branchCurrents(result.voltageV, segment, device)};
}

function boundedNoise(t, salt) {
  const x = Math.sin(t * 1973.217 + salt * 31.17) * 43758.5453;
  return 2 * (x - Math.floor(x)) - 1;
}

export function recorderInputs(voltageV, polarizationV, sourceUA, time, route, calibration) {
  let v = voltageV, p = polarizationV, i = sourceUA;
  const standardV = METROLOGY.calibrationV;
  if (route === 1) { v = 0; p = 0; i = 0; }
  if (route >= 2 && route <= 5) {
    v = route === 2 ? standardV : route === 5 ? standardV / 2 : 0;
    p = route === 3 ? standardV / 2 : route === 5 ? standardV / 4 : 0;
    i = (route === 4 ? 1 : route === 5 ? .5 : 0) *
      standardV / METROLOGY.calibrationShuntOhm * 1e6;
  }
  if (route === 6) {
    const phase = (time * METROLOGY.clockHz) % 1;
    v = standardV * (phase < .5 ? 2 * phase : 2 * (1 - phase));
    p = standardV - v; i = 0;
  }
  const matrix = calibration.matrix ?? [
    [calibration.voltageGain, 0, 0],
    [0, calibration.polarizationGain, 0],
    [calibration.commonModeUAperV, 0, calibration.currentGain],
  ];
  const inputs = [v, p, i];
  const coupled = matrix.map(row => row.reduce((sum, a, j) => sum + a * inputs[j], 0));
  return coupled.map((value, j) => value +
    [calibration.voltageOffsetV, calibration.polarizationOffsetV, calibration.currentOffsetUA][j]);
}

export function recorderDigits(values, time, calibration) {
  return {
    voltageV: digitize(values[0] +
      .0008 * boundedNoise(time, calibration.salt), CC.voltageResolutionV),
    polarizationV: digitize(values[1] +
      .0008 * boundedNoise(time, calibration.salt + 1), CC.voltageResolutionV),
    currentUA: digitize(values[2] +
      .001 * boundedNoise(time, calibration.salt + 2), CC.currentResolutionUA),
  };
}

export function instrumentSignals(voltageV, polarizationV, sourceUA, time, route, calibration) {
  return recorderDigits(recorderInputs(voltageV, polarizationV, sourceUA, time, route, calibration),
    time, calibration);
}
