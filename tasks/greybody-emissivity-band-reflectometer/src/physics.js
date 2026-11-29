// Pure SI radiometry; mechanical lengths enter in mm, temperatures in °C.
export const SIGMA = 5.670374419e-8; // W m^-2 K^-4 (SI)
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const quantize = (x, q) => Math.round(x / q) * q;

export function netExitance(temperatureC, ambientC) {
 const T = temperatureC + 273.15, Ta = ambientC + 273.15;
 if (T <= 0 || Ta <= 0) throw Error('Temperature must exceed absolute zero');
 return SIGMA * (T ** 4 - Ta ** 4);
}

// Exact on-axis disk factor for a differential, parallel receiver.
// Finite receiver size and cavity spectral structure are neglected.
export function diskFactor(radiusMM, distanceMM) {
 if (!(radiusMM > 0) || !(distanceMM > 0)) throw Error('Invalid optical geometry');
 return radiusMM ** 2 / (radiusMM ** 2 + distanceMM ** 2);
}

export function radiantPower({temperatureC, ambientC, emissivity,
 radiusMM, distanceMM, areaMM2}) {
 if (!(emissivity >= 0 && emissivity <= 1) || !(areaMM2 > 0))
  throw Error('Invalid radiometric material or receiver');
 return emissivity * netExitance(temperatureC, ambientC)
  * diskFactor(radiusMM, distanceMM) * areaMM2 * 1e-6;
}

export function thermopileMV(powerW, responsivityVPerW, offsetMV) {
 return offsetMV + 1000 * responsivityVPerW * powerW;
}

export function relax(value, target, seconds, tauS) {
 if (!(seconds >= 0) || !(tauS > 0)) throw Error('Invalid relaxation time');
 return target + (value - target) * Math.exp(-seconds / tauS);
}

// Includes a small temperature correction when the two contact probes differ.
// Inputs are public, quantized readings, not specimen parameters.
export function emissivityFromReadings({blackMV, sampleMV, darkMV,
 blackC, sampleC, ambientC, referenceEmissivity}) {
 const denominator = blackMV - darkMV;
 if (!(denominator > 0) || !(sampleC > ambientC) || !(blackC > ambientC))
  throw Error('A heated, positive blackbody reference is required');
 return referenceEmissivity * (sampleMV - darkMV) / denominator
  * netExitance(blackC, ambientC) / netExitance(sampleC, ambientC);
}
