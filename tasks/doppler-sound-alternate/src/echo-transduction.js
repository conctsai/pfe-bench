import {G} from './geometry.js';

// Fixed electronic apparatus calibration, NOT a specimen/nuisance RNG draw.
// A separately trimmed LO heterodynes the 40 kHz echo to an audio IF.
// The trim is measurable from a stationary echo rather than assumed zero.
export const ECHO_IF = Object.freeze({loTrimHz: 80.3, lowPassHz: 2000});

// cos(phi_RF)*cos(phi_LO) = [cos(phi_RF-phi_LO)+cos(phi_RF+phi_LO)]/2.
// After the low-pass removes the sum term, a frequency counter measures the
// magnitude of the difference-phase slope. Eligible RF gates are affine in
// phase (constant reflector velocity, including rest), so this is the exact
// integrated IF gate mean; it is not an added numerical readout offset.
export function mixerHz(rfHz) {
 const difference = Math.abs(rfHz - (G.sourceHz + ECHO_IF.loTrimHz));
 return difference <= ECHO_IF.lowPassHz ? difference : null;
}
