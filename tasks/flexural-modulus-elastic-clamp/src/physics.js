// SI mechanics. Geometry at the public controls is in mm; mass display is in g.
import {cuffedResponse} from './cuffed-beam.js';
export const ROOTS = Object.freeze([4.730040744862704, 7.853204624095838]);
export const NODES = Object.freeze([0.2241575, 0.7758425]);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const quantize = (v, q) => Math.round(v / q) * q;

export function section({lengthMM, widthMM, thicknessMM, massG}) {
 const L = lengthMM / 1000, b = widthMM / 1000, h = thicknessMM / 1000;
 const m = massG / 1000;
 if (![L, b, h, m].every(v => Number.isFinite(v) && v > 0))
  throw Error('Invalid rectangular beam');
 return {L, b, h, m, area: b*h, I: b*h**3/12, rho: m/(L*b*h)};
}

// Static weighing through the two suspension load cells; their tare is removed.
export function supportLoads(specimen, leftMM, rightMM, g = 9.80665) {
 const weight=specimen.massG/1000*g;
 const rightN=weight*(specimen.lengthMM/2-leftMM)/(rightMM-leftMM);
 return {leftN:weight-rightN,rightN};
}

export function naturalFrequency(specimen, modulusGPa, mode = 0) {
 const {L, I, m} = section(specimen);
 return ROOTS[mode]**2 / (2*Math.PI) * Math.sqrt(modulusGPa*1e9*I/(m*L**3));
}

export function inferModulus(specimen, frequencyHz) {
 const {L, I, m} = section(specimen);
 return (2*Math.PI*frequencyHz)**2 * m*L**3 / (ROOTS[0]**4 * I) / 1e9;
}

// Free-free eigenfunction: displacement = 1 at the left free end.
// The rigid-body roots are excluded. Integral_0^1 phi^2 du = 1/4.
export function modeShape(u, mode = 0) {
 const b = ROOTS[mode];
 const s = (Math.cosh(b)-Math.cos(b))/(Math.sinh(b)-Math.sin(b));
 const x = b*u;
 return (Math.cosh(x)+Math.cos(x)-s*(Math.sinh(x)+Math.sin(x)))/2;
}

export function modalResponse(specimen, modulusGPa, damping, setup) {
 if(setup.supportLocks?.left || setup.supportLocks?.right)
  return cuffedResponse(specimen,modulusGPa,damping,setup);
 // Deliberately preserve the original flexible-thread branch bit for bit.
 const {m} = section(specimen);
 const {frequencyHz, leftMM, rightMM, gapMM, power, measuring} = setup;
 const driveU = setup.excitation === 'centre' ? .5 : .08;
 const pickupU = .92;
 // Acoustic force is calibrated at 1 mm, with finite air-gap coupling.
 const forceN = power && !measuring
  ? .001 * setup.drive * Math.exp(-(gapMM-1)/2) : 0;
 let re = 0, im = 0;
 const modes = ROOTS.map((_, mode) => {
  const modalMass = m/4;
  const nodeLoss = modeShape(leftMM/specimen.lengthMM, mode)**2
   + modeShape(rightMM/specimen.lengthMM, mode)**2;
  // Weak elastic-thread perturbation. Off-node contact adds stiffness and loss.
  const omega0 = 2*Math.PI*naturalFrequency(specimen, modulusGPa, mode);
  const omega = Math.sqrt(omega0**2 + 1200*nodeLoss/modalMass);
  const zeta = damping + .08*nodeLoss;
  const r = frequencyHz/(omega/(2*Math.PI));
  const a = 1-r*r, b = 2*zeta*r;
  const gain = forceN*modeShape(driveU, mode)/(modalMass*omega**2);
  const qr = gain*a/(a*a+b*b), qi = -gain*b/(a*a+b*b);
  re += qr*modeShape(pickupU, mode);
  im += qi*modeShape(pickupU, mode);
  return {re: qr, im: qi, tau: 1/(zeta*omega)};
 });
 return {re, im, modes};
}

// Envelope settling, not an instantaneous peak finder. Re-tuning requires wait.
export function settleResponse(previous, target, seconds) {
 const modes = target.modes.map((v, i) => {
  const old = previous?.modes?.[i] ?? {re: 0, im: 0};
  const retain = Math.exp(-seconds/Math.max(.12, v.tau));
  return {re: v.re+(old.re-v.re)*retain,
   im: v.im+(old.im-v.im)*retain, tau: v.tau,...(v.shape?{shape:v.shape}:{})};
 });
 return {modes,
  re: modes.reduce((s,v,i) => s+v.re*(v.shape?v.shape(.92):modeShape(.92,i)),0),
  im: modes.reduce((s,v,i) => s+v.im*(v.shape?v.shape(.92):modeShape(.92,i)),0)};
}

export function displacementMM(response, u, phase) {
 return 1000*response.modes.reduce((s,v,i) =>
  s+(v.shape?v.shape(u):modeShape(u,i))*(v.re*Math.cos(phase)-v.im*Math.sin(phase)),0);
}
