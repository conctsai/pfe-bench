import {random} from '../optics/physics.js';

// Stable vertical-amplifier calibration, separate from the specimen/setup RNG.
// The calibrated attenuator steps and timebase remain unchanged. This is a
// positive deflection gain, not noise, an input offset, or a phase correction.
export const VERTICAL_ACCURACY = .03;
export function amplifierSensitivities(seed) {
 const calibrationRng = random((seed ^ 0x524c4341) >>> 0);
 return [0,1].map(()=>1 + VERTICAL_ACCURACY*(2*calibrationRng()-1));
}

// The BAL knob adjusts a real bounded amplifier feedback ratio. It neither
// changes the circuit nor cancels the (unchanged) factory sensitivity errors.
export function deflectionSensitivity(s,ch) {
 const balance=ch===1&&s.knobs.balance!==undefined ? .8+.4*s.knobs.balance : 1;
 return (s.verticalSensitivity?.[ch]??1)*balance;
}

// Symmetric differential-driver headroom: 60 V / (10 V per division).
// d(output)/d(input) at zero remains the original calibrated sensitivity.
export const CH2_DRIVER_LIMIT_DIV=6;
export function analogDeflection(s,ch,voltsOverDivision){
 const linear=voltsOverDivision*deflectionSensitivity(s,ch);
 return s.task==='rlc'&&s.instrument.kind==='analog'&&ch===1
  ?CH2_DRIVER_LIMIT_DIV*Math.tanh(linear/CH2_DRIVER_LIMIT_DIV):linear;
}

// Exactly the values printed by the counter, resistance display and C label.
// This interface contains no unknown coil quantities or calibration factors.
export function nativePanel(s) {
 return {
  frequency: Number(s.knobs.frequency.toFixed(1)),
  addedResistance: Number(s.knobs.resistance.toFixed(1)),
  capacitanceMicrofarad: Number((s.circuit.C*1e6).toFixed(3)),
 };
}
