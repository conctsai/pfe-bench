import {G} from './geometry.js';

// Uniform area collection from a radial binary reflective track. Apertures
// are concentric annular sectors, so the radial area factor cancels exactly.
// Both slit widths are smaller than the bright and dark stripe widths.
export function brightFraction(angleDeg,widthDeg) {
 const e=G.encoder,P=e.pitchDeg;
 const wrapped=((angleDeg+P/2)%P+P)%P-P/2;
 return Math.max(0,Math.min(1,(e.brightWidthDeg/2+widthDeg/2-Math.abs(wrapped))/widthDeg));
}
// Ideal compensated matched-junction log receivers. Collection is linear in
// illuminated area/current, not in voltage. Positive bias current prevents a
// zero-light singularity. The subsequent RC network integrates these voltages.
export function receiverVoltage(channel,fraction) {
 const r=G.encoder.receivers[channel];
 const current=r.darkMicroamp+(r.brightMicroamp-r.darkMicroamp)*fraction;
 return r.referenceV+r.slopeVPerDecade*Math.log10(current/r.darkMicroamp);
}
export function photodiodeSignal(angleRad) {
 const e=G.encoder,theta=angleRad*180/Math.PI;
 const shift=e.separationDeg/e.periods;
 return {voltageA:receiverVoltage('A',brightFraction(theta,e.apertureA_Deg)),
  voltageB:receiverVoltage('B',brightFraction(theta-shift,e.apertureB_Deg))};
}
export function adcVoltage(v) {
 const e=G.encoder;
 return Math.round(Math.max(0,Math.min(e.fullScaleV-e.adcQuantumV,v))/e.adcQuantumV)*e.adcQuantumV;
}
export function photodiodeVoltages(angleRad) {
 const q=photodiodeSignal(angleRad);
 return {voltageA:adcVoltage(q.voltageA),voltageB:adcVoltage(q.voltageB)};
}
export function detectorPositions(radius) {
 const track=radius-5,delta=G.encoder.separationDeg*Math.PI/180/G.encoder.periods;
 return {A:[-track,0],B:[-track*Math.cos(delta),track*Math.sin(delta)]};
}
