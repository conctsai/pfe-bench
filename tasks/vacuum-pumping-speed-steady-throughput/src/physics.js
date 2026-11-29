// Vacuum quantities: P in Pa (absolute), V in L, S/C in L/s, Q in Pa·L/s.
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const ATM_PA = 101325;
export const PLATEAU = Object.freeze([1, 100]);

// Calibrated dry-pump plateau; speed falls continuously below 1 Pa.
export function pumpSpeed(pressurePa, nominalLps) {
 return nominalLps * Math.min(1, Math.max(0, pressurePa) / PLATEAU[0]);
}

// A gate valve reduces the measured line conductance. At its hard closed stop
// it isolates the chamber exactly. The inlet is an independent metering leak.
export function chamberSpeed(pressurePa, valve, device, pump = true) {
 if (!pump || valve <= 0) return 0;
 const s = pumpSpeed(pressurePa, device.pumpLps);
 const c = device.lineLps * clamp(valve, 0, 1) ** 2;
 return s > 0 ? s * c / (s + c) : 0;
}

export function derivatives(p, g, controls, device) {
 const s = chamberSpeed(p, controls.valve, device, controls.pump);
 const leak = controls.inlet * device.inletMaxQ * Math.max(0, 1 - p / ATM_PA);
 return {
  pressure: (device.backgroundQ + leak - s * p) / device.volumeL,
  gauge: (p - g) / device.gaugeTauS
 };
}

// Coupled RK4, short compared with both gauge and pumping time constants.
// Numerical clipping implements nonnegative absolute P and the atmospheric
// boundary; no reset operation teleports either pressure or the gauge.
export function evolve(pressure, gauge, seconds, controls, device) {
 if (seconds === 0) return {pressure, gauge};
 const n = Math.ceil(seconds / Math.min(.04, device.gaugeTauS / 6));
 const dt = seconds / n;
 let p = pressure, g = gauge;
 for (let i = 0; i < n; i++) {
  const a = derivatives(p, g, controls, device);
  const b = derivatives(p + dt * a.pressure / 2, g + dt * a.gauge / 2, controls, device);
  const c = derivatives(p + dt * b.pressure / 2, g + dt * b.gauge / 2, controls, device);
  const d = derivatives(p + dt * c.pressure, g + dt * c.gauge, controls, device);
  p = clamp(p + dt / 6 * (a.pressure + 2*b.pressure + 2*c.pressure + d.pressure), 0, ATM_PA);
  g = clamp(g + dt / 6 * (a.gauge + 2*b.gauge + 2*c.gauge + d.gauge), 0, ATM_PA);
 }
 return {pressure:p, gauge:g};
}

export function quantized(value, quantum, digits) {
 return Number((Math.round(value / quantum) * quantum).toFixed(digits));
}

// Three equally spaced gauge samples in the plateau obey the same exponential
// as chamber P once the independent gauge transient has settled. Constant Q
// cancels. This is data reduction, not access to the hidden pump parameters.
export function speedFromTriplet(volumeL, samples) {
 const [a,b,c] = samples;
 const dt = b.timeS - a.timeS;
 if (!(dt > 0) || Math.abs(c.timeS - b.timeS - dt) > .011)
  throw Error('Samples must have equal positive time intervals');
 const ratio = (b.pressurePa - c.pressurePa) / (a.pressurePa - b.pressurePa);
 if (!(ratio > 0 && ratio < 1)) throw Error('Pressure differences do not resolve a decay');
 return -volumeL / dt * Math.log(ratio);
}
