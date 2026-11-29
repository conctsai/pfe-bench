import {G} from './geometry.js';

export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const quantize = (x, q) => Math.round(x / q) * q;
export function geometricCapacitance(radiusMm=G.electrodeRadiusMm, thicknessMm=G.sampleThicknessMm) {
 return G.epsilon0 * Math.PI * (radiusMm * 1e-3) ** 2 / (thicknessMm * 1e-3);
}
// e^(+i wt) convention: epsilon* = epsilon' - i epsilon''.
// A Debye branch is a series R-C in parallel with C_inf and a DC leak.
export function admittance(fHz, sample, gapMm=0) {
 if (!(fHz > 0) || !Number.isFinite(fHz) || gapMm < 0) throw Error('Invalid excitation');
 const w = 2 * Math.PI * fHz, u = w * sample.tauS;
 const C0 = geometricCapacitance();
 const storageF = C0 * (sample.epsInf + sample.deltaEps / (1 + u*u));
 const polarizationLossF = C0 * sample.deltaEps * u / (1 + u*u);
 let re = sample.leakageS + w * polarizationLossF;
 let im = w * storageF;
 // An unseated upper electrode inserts a real air layer, in series.
 if (gapMm > 0) {
  const airF = geometricCapacitance(G.electrodeRadiusMm, gapMm);
  const norm = re*re + im*im;
  const zr = re / norm, zi = -im / norm - 1 / (w * airF);
  const zz = zr*zr + zi*zi;
  re = zr / zz; im = -zi / zz;
 }
 im += w * G.strayPf * 1e-12;
 return {conductanceS:re, susceptanceS:im, storageF:im/w,
  totalLossF:re/w, polarizationLossF};
}
// Causal step response, normalized to the additional equilibrium polarization.
export function relaxationStep(timeS, tauS) {
 if (!(tauS > 0)) throw Error('Invalid relaxation time');
 return timeS < 0 ? 0 : -Math.expm1(-timeS / tauS);
}
export function bridgeTarget(fKHz, sample, gapMm) {
 const a = admittance(fKHz * 1000, sample, gapMm);
 return {capacitancePf:a.storageF*1e12, conductanceNS:a.conductanceS*1e9};
}
export function settleBridge(previous, target, seconds) {
 const a = -Math.expm1(-seconds / G.bridgeTimeS);
 return {
  capacitancePf:previous.capacitancePf + a*(target.capacitancePf-previous.capacitancePf),
  conductanceNS:previous.conductanceNS + a*(target.conductanceNS-previous.conductanceNS)
 };
}
// Swept envelopes of the rendered knurled knobs, lid, screw and stop collar.
// Designed joints (shaft inside a bore; parts of one rigid assembly) are not
// collisions. Distances and penetration are in mm, NOT metres.
export function mechanicalClearances(variant, gapMm) {
 const L=G.layouts[variant], M=G.mechanics;
 const [kx,ky,kz]=L.controls.frequency;
 const body=L.source??L.housing;
 const knobR=Math.hypot(M.frequencyKnobRadius+.55,.6);
 const [px,py]=L.controls.power;
 const screen=L.sourceScreen??L.bridgeScreen;
 const liftR=Math.hypot(M.liftKnobRadius+.55,.6);
 const c={
  electrode_to_sample:gapMm,
  collar_to_upper_stop:M.gapMax-gapMm,
  lid_to_crosshead:M.beamBottom-M.lidTop-gapMm,
  lid_to_posts:M.postOffset-M.postRadius-M.lidRadius,
  lid_to_ruler:35-12/2-M.lidRadius, // rendered rule: centre X=35, width=12
  lid_to_terminals:43-7-M.lidRadius, // shared terminal primitive radius=7
  screw_to_bore:M.bearingInner-M.shaftRadius,
  lift_knob_to_posts:M.postOffset-M.postRadius-liftR,
  lift_knob_to_crosshead:M.liftKnobZ+gapMm+M.knobBottom-M.beamTop,
  frequency_knob_to_fascia:kz+M.knobBottom-body.top,
  frequency_knob_to_power:Math.hypot(kx-px,ky-py)-knobR-M.buttonRadius,
  frequency_knob_to_screen:screen.center[1]-screen.size[1]/2-4-ky-knobR,
  frequency_knob_to_edge:Math.min(body.size[0]/2-Math.abs(kx-body.center[0]),body.size[1]/2-Math.abs(ky-body.center[1]))-knobR
 };
 const minimumClearanceMm=Math.min(...Object.values(c));
 return {clearancesMm:c, minimumClearanceMm, penetrationMm:Math.max(0,-minimumClearanceMm)};
}
export function mechanicalSweep(variant, fromGap, toGap) {
 // All translation clearances are affine in lift. Endpoint extrema cover
 // the continuous path, and the circular knurl envelope covers every angle.
 const a=mechanicalClearances(variant,fromGap), b=mechanicalClearances(variant,toGap);
 return {penetrationMm:Math.max(a.penetrationMm,b.penetrationMm),
  minimumClearanceMm:Math.min(a.minimumClearanceMm,b.minimumClearanceMm),
  clearancesMm:b.clearancesMm};
}

// This is the complete numeric interface to the two real bridge displays.
export function screenReading(state, analog) {
 const status = !state.power ? 'OFF' : state.gapMm > 1e-8 ? 'OPEN'
  : state.stableS < G.readyTimeS ? 'SETTLE' : 'READY';
 const enabled = status === 'SETTLE' || status === 'READY';
 const overload = enabled && (analog.capacitancePf > 1999.99 || analog.conductanceNS > 19999.9);
 return {
  power:state.power, status:overload?'OVERLOAD':status,
  fKHz:state.power?quantize(state.frequencyKHz,G.frequencyQuantumKHz):null,
  capacitancePf:enabled&&!overload?quantize(analog.capacitancePf,G.capacitanceQuantumPf):null,
  conductanceNS:enabled&&!overload?quantize(analog.conductanceNS,G.conductanceQuantumNS):null,
  driveVrms:state.power?G.driveVrms:0,
  overload
 };
}
