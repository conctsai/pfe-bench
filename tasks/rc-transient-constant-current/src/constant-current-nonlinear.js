import {branchCurrents} from './constant-current-physics.js';
import {METROLOGY} from './constant-current-metrology.js';
import {ladderRates} from './constant-current-recorder.js';

// A stable quartic dielectric energy gives Q=C*V+K*V^3/3 and Cdiff=C+K*V^2.
export function storageChargeUC(v, device, probeUF = 0) {
  return (device.capacitanceUF + probeUF) * v +
    (device.storageQuadraticUFperV2 ?? 0) * v ** 3 / 3;
}

export function voltageFromChargeUC(q, device, probeUF = 0) {
  const c = device.capacitanceUF + probeUF, k = device.storageQuadraticUFperV2 ?? 0;
  if (!(c > 0) || !(k >= 0) || !Number.isFinite(q)) throw Error('Invalid dielectric state');
  if (k === 0 || q === 0) return q / c;
  const magnitude = Math.abs(q);
  let v = Math.min(magnitude / c, Math.cbrt(3 * magnitude / k));
  for (let n = 0; n < 16; n++) {
    const correction = (c * v + k * v ** 3 / 3 - magnitude) / (c + k * v * v);
    v -= correction;
    if (Math.abs(correction) < 1e-13) break;
  }
  return Math.sign(q) * v;
}

export function integrateNonlinear(v, p, seconds, segment, device, recorder = null) {
  if (!(seconds >= 0) || !Number.isFinite(seconds)) throw Error('Invalid dielectric interval');
  // Integrate charge, not C(V)*V. All branch integrals use the same RK stages,
  // preserving KCL even through compliance and polarization rebound.
  let y = [storageChargeUC(v, device, segment.probeUF), p, 0, 0, 0, 0, 0, 0, 0];
  if (recorder) y.push(...recorder.values, ...recorder.middle);
  const keys = ['sourceChargeC', 'resetChargeC', 'leakageChargeC', 'inputChargeC',
    'guardChargeC', 'absorptionChargeC', 'polarizationInputChargeC'];
  const rhs = (a, t) => {
    const V = voltageFromChargeUC(a[0], device, segment.probeUF), P = a[1];
    const branches = branchCurrents(V, segment, device);
    const source = branches.sourceA * 1e6, reset = branches.resetA * 1e6;
    const insulation = V / device.leakageOhm * 1e6 +
      (device.cubicLeakageAperV3 ?? 0) * V ** 3 * 1e6;
    const input = segment.probeG * V * 1e6;
    const guard = (segment.guardG * V + (segment.guardCubicAperV3 ?? 0) * V ** 3) * 1e6;
    const absorption = (V - P) / METROLOGY.absorptionOhm * 1e6;
    const polarizationInput = P / METROLOGY.polarizationInputOhm * 1e6;
    const derivative = [source - reset - insulation - input - guard - absorption,
      (absorption - polarizationInput) / device.absorptionUF,
      source, reset, insulation, input, guard, absorption, polarizationInput];
    if (recorder) {
      const target = recorder.input(V, P, source, recorder.startTime + t);
      const rates = target.map((value, j) =>
        ladderRates(value, a[j + 12], a[j + 9], recorder.sections[j]));
      derivative.push(...rates.map(rate => rate[1]), ...rates.map(rate => rate[0]));
    }
    return derivative;
  };
  const minTime = Math.min(device.absorptionUF * 1e-6 * METROLOGY.absorptionOhm,
    (device.capacitanceUF + segment.probeUF) * 1e-6 /
      (1 / device.resetOhm + 1 / 20000 + segment.probeG + segment.guardG));
  const count = Math.max(1, Math.ceil(seconds / Math.min(.0001, minTime / 24)));
  const h = seconds / count;
  for (let n = 0; n < count; n++) {
    const t = n * h;
    const a = rhs(y, t), b = rhs(y.map((v, i) => v + h * a[i] / 2), t + h / 2);
    const c = rhs(y.map((v, i) => v + h * b[i] / 2), t + h / 2);
    const d = rhs(y.map((v, i) => v + h * c[i]), t + h);
    y = y.map((v, i) => v + h * (a[i] + 2 * b[i] + 2 * c[i] + d[i]) / 6);
  }
  const voltageV = voltageFromChargeUC(y[0], device, segment.probeUF);
  const result = {voltageV, polarizationV: y[1]};
  if (recorder) {
    result.recorderValues = y.slice(9, 12);
    result.recorderMiddle = y.slice(12, 15);
  }
  keys.forEach((key, i) => { result[key] = y[i + 2] * 1e-6; });
  result.inputChargeC += segment.probeUF * 1e-6 * (voltageV - v);
  return {...result, ...branchCurrents(voltageV, segment, device),
    leakageA: voltageV / device.leakageOhm +
      (device.cubicLeakageAperV3 ?? 0) * voltageV ** 3};
}
