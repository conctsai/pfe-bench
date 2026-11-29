import {G} from './geometry.js';

export const SIGMA = 5.670374419e-8; // W/(m² K⁴)
export const MAX_STEP_S = 0.25;
export const MAX_WAIT_S = 86400;

export function rounded(value, digits = 2) {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
}

// Factorization avoids cancellation close to ambient temperature.
// p contains ambientC, h, massKg, specificHeat, heater.
export function heatLoss(temperatureC, p) {
  const k = temperatureC + 273.15;
  const ka = p.ambientC + 273.15;
  const radiationConductance =
    G.emissivity * SIGMA * (k + ka) * (k * k + ka * ka);
  return G.area * (temperatureC - p.ambientC) *
    (p.h + radiationConductance);
}

export function temperatureRate(temperatureC, p) {
  const loss = heatLoss(temperatureC, p);
  let power = p.heater ? G.heaterPower : 0;
  if (p.heater && temperatureC >= G.thermostatC)
    power = Math.min(power, Math.max(0, loss));
  return (power - loss) / (p.massKg * p.specificHeat);
}

export function advanceTemperature(temperatureC, seconds, p) {
  if (seconds === 0) return temperatureC;
  const steps = Math.ceil(seconds / MAX_STEP_S);
  const dt = seconds / steps;
  const capacity = p.massKg * p.specificHeat;
  const power = p.heater ? G.heaterPower : 0;
  const rate = t => (power - heatLoss(t, p)) / capacity;
  let t = temperatureC;

  for (let i = 0; i < steps; i++) {
    const k1 = rate(t);
    const k2 = rate(t + dt * k1 / 2);
    const k3 = rate(t + dt * k2 / 2);
    const k4 = rate(t + dt * k3);
    let next = t + dt * (k1 + 2 * k2 + 2 * k3 + k4) / 6;

    if (p.heater) {
      // Throughout supported bounds, full power heats monotonically to 86°C.
      // Crossing that boundary leaves the rest of the step thermostatically held.
      next = Math.min(G.thermostatC, next);
    } else {
      // Passive evolution cannot cross ambient, including initially cold starts.
      next = Math.max(Math.min(t, p.ambientC),
        Math.min(Math.max(t, p.ambientC), next));
    }
    t = next;
  }
  return t;
}
