import {G, GLASS_MM, PUMP_BORE_MM, PUMP_STROKE_MM} from './geometry.js';

export const R = 8.31446261815324; // J mol^-1 K^-1
export const VOLUME_M3 =
 Math.PI * (G.tankRadius - GLASS_MM) ** 2 *
 (G.tankHeight - 2 * GLASS_MM) * 1e-9;
export const PUMP_VOLUME_M3 =
 Math.PI * (PUMP_BORE_MM / 2) ** 2 * PUMP_STROKE_MM * 1e-9;
export const OPEN_MAX_STEP_S = .001;
export const TEMPERATURE_LAG_S = .4;
export const RANGE_MARGIN_KPA = .25;

export const METERS = Object.freeze({
 pressureMinKPa: -5,
 pressureMaxKPa: 25,
 temperatureMinC: -30,
 temperatureMaxC: 80,
 pressureStep: Object.freeze({digital: .01, analog: .1}),
 temperatureStep: Object.freeze({digital: .1, analog: .5})
});

function quantize(value, step) {
 return Number((Math.round(value / step) * step).toFixed(6)) || 0;
}

// Native readings only. Analog precision denotes visual interpolation;
// its actual rendered pointer should use the continuous state value.
export function nativeReadout(s) {
 return {
  variant: s.variant, t: s.t, vent: s.vent, pumpCount: s.pumpCount,
  gaugeKPa: quantize(s.gaugeKPa, METERS.pressureStep[s.variant]),
  gasC: quantize(s.gasC, METERS.temperatureStep[s.variant]),
  ambientKPa: s.ambientKPa, ambientC: s.ambientC
 };
}

// Exact first-order sensor response to base + amplitude*exp(-t/sourceTau).
function sensorAfter(value, base, amplitude, dt, sensorTau, sourceTau) {
 const es = Math.exp(-dt / sensorTau);
 const response = Math.abs(sourceTau - sensorTau) < 1e-10
  ? dt / sensorTau * es
  : sourceTau / (sourceTau - sensorTau) *
    (Math.exp(-dt / sourceTau) - es);
 return base + (value - base) * es + amplitude * response;
}

export function createTankModel({
 gamma, ambientKPa, ambientC, pressureKPa, gasC,
 ventTau, thermalTau, gaugeTau = .025, zeroKPa = 0
}) {
 const P0 = ambientKPa * 1000, T0 = ambientC + 273.15;
 const cv = R / (gamma - 1), cp = gamma * cv;
 // Gives the specified small-signal, adiabatic pressure time constant.
 const conductance = VOLUME_M3 / (gamma * R * T0 * ventTau);
 const temperature = gasC + 273.15;
 const n0 = pressureKPa * 1000 * VOLUME_M3 / (R * temperature);
 // State: mol, J, pressure-sensor Pa relative to ambient, thermometer K.
 let y = [n0, n0 * cv * temperature, pressureKPa * 1000 - P0, temperature];

 function pressure(v = y) {
  const T = v[1] / (v[0] * cv);
  return v[0] * R * T / VOLUME_M3;
 }
 function check() {
  if (!y.every(Number.isFinite) || y[0] <= 0 || y[1] <= 0)
   throw Error('Nonphysical tank integration state');
 }
 function rates(v) {
  const [n, U, sensorP, sensorT] = v;
  const T = U / (n * cv), P = n * R * T / VOLUME_M3;
  const inlet = conductance * Math.max(P0 - P, 0);
  const outlet = conductance * Math.max(P - P0, 0);
  const heat = n * cv * (T0 - T) / thermalTau;
  return [
   inlet - outlet,
   heat + cp * T0 * inlet - cp * T * outlet,
   (P - P0 - sensorP) / gaugeTau,
   (T - sensorT) / TEMPERATURE_LAG_S
  ];
 }
 const shifted = (v, derivative, dt) =>
  v.map((value, i) => value + derivative[i] * dt);

 function advance(seconds, vent) {
  if (seconds === 0) return;
  if (!vent) {
   const oldT = y[1] / (y[0] * cv);
   const equilibriumP = y[0] * R * T0 / VOLUME_M3 - P0;
   y[2] = sensorAfter(y[2], equilibriumP,
    pressure() - P0 - equilibriumP, seconds, gaugeTau, thermalTau);
   y[3] = sensorAfter(y[3], T0, oldT - T0,
    seconds, TEMPERATURE_LAG_S, thermalTau);
   const equilibriumU = y[0] * cv * T0;
   y[1] = equilibriumU +
    (y[1] - equilibriumU) * Math.exp(-seconds / thermalTau);
  } else {
   const count = Math.ceil(seconds /
    Math.min(OPEN_MAX_STEP_S, ventTau / 24, gaugeTau / 24));
   const h = seconds / count;
   for (let j = 0; j < count; j++) {
    const a = rates(y);
    const b = rates(shifted(y, a, h / 2));
    const c = rates(shifted(y, b, h / 2));
    const d = rates(shifted(y, c, h));
    y = y.map((value, i) =>
     value + h * (a[i] + 2 * b[i] + 2 * c[i] + d[i]) / 6);
   }
  }
  check();
 }

 function pump() {
  // One room-air bolus. Its inlet energy is enthalpy, not internal energy.
  const dn = P0 * PUMP_VOLUME_M3 / (R * T0);
  const candidate = [y[0] + dn, y[1] + cp * T0 * dn];
  const hotP = pressure(candidate);
  const equilibriumP = candidate[0] * R * T0 / VOLUME_M3;
  const limit = P0 +
   (METERS.pressureMaxKPa - RANGE_MARGIN_KPA) * 1000;
  if (Math.max(hotP, equilibriumP) > limit) return false;
  y[0] = candidate[0];
  y[1] = candidate[1];
  // Neither sensor jumps when the physical pressure changes.
  check();
  return true;
 }

 function sample() {
  return {
   pressureKPa: pressure() / 1000,
   gaugeKPa: y[2] / 1000 + zeroKPa,
   gasC: y[3] - 273.15
  };
 }
 check();
 return {advance, pump, sample};
}
