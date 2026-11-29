import {D, DESIGNS} from './design-geometry.js';
import {clamp} from './physics.js';

export function contactRoute(design, position) {
  const modes = DESIGNS[design].modes;
  const reach = D.padRadius + D.shoeRadius;
  const index = modes.findIndex((_, i) => Math.abs(position - i * D.contactSpacing) <= reach);
  return index < 0 ? 'open' : modes[index];
}

export function travel(position, requestedIndex, seconds) {
  const target = requestedIndex * D.contactSpacing;
  return position + clamp(target - position, -D.selectorSpeed * seconds, D.selectorSpeed * seconds);
}

// Ohmic nodes. The standard ammeter is UPSTREAM of the split, with its own
// burden. No standard voltmeter is connected during either measurement protocol.
// Wire/switch resistance is negligible compared with the calibrated box (0.1 Ω).
export function solveDesignCircuit(design, route, emfV, resistance, coilOhm) {
  const variant = DESIGNS[design].variant;
  const sourceOhm = D.ballastOhm + D.ammeterBurdenOhm;
  if (route === 'open') return {totalA: 0, coilA: 0, boxA: 0, loadV: 0, loadOhm: Infinity};
  const substituted = route === 'substitute';
  const converted = route === 'converted';
  const parallel = converted && variant === 'ammeter';
  const series = converted && variant === 'voltmeter';
  const loadOhm = substituted ? resistance : parallel ? coilOhm * resistance / (coilOhm + resistance)
    : series ? coilOhm + resistance : coilOhm;
  const totalA = emfV / (sourceOhm + loadOhm);
  const loadV = totalA * loadOhm;
  const coilA = substituted ? 0 : parallel ? loadV / coilOhm : totalA;
  const boxA = substituted ? totalA : parallel ? totalA - coilA : series ? totalA : 0;
  return {totalA, coilA, boxA, loadV, loadOhm};
}

// J θ'' + b θ' + κ θ = N B A I. Normalize θ by full-scale angle:
// κ/J = ω² and b/(2 sqrt(J κ)) = ζ. Exact free response on each contact interval.
// Stops are perfectly inelastic; substeps resolve encounters with the stops.
export function movementStep(fraction, velocity, currentFraction, seconds, cubic=0,zero=0) {
  if(cubic||zero){
    // Geometric stiffening of a real suspension spring, not a warped display.
    const rhs=(x,v)=>[v,D.omega**2*((1+cubic)*currentFraction-(x-zero)-cubic*(x-zero)**3)-2*D.damping*D.omega*v];
    const a=rhs(fraction,velocity),b=rhs(fraction+seconds*a[0]/2,velocity+seconds*a[1]/2),
      c=rhs(fraction+seconds*b[0]/2,velocity+seconds*b[1]/2),d=rhs(fraction+seconds*c[0],velocity+seconds*c[1]);
    let f=fraction+seconds*(a[0]+2*b[0]+2*c[0]+d[0])/6,v=velocity+seconds*(a[1]+2*b[1]+2*c[1]+d[1])/6;
    if(f<=D.needleMin){f=D.needleMin;v=Math.max(0,v);}if(f>=D.needleMax){f=D.needleMax;v=Math.min(0,v);}return {fraction:f,velocity:v};
  }
  if (!seconds) return {fraction, velocity};
  const a = D.damping * D.omega;
  const b = D.omega * Math.sqrt(1 - D.damping ** 2);
  const y = fraction - currentFraction;
  const B = (velocity + a * y) / b;
  const e = Math.exp(-a * seconds), c = Math.cos(b * seconds), s = Math.sin(b * seconds);
  let f = currentFraction + e * (y * c + B * s);
  let v = e * ((-a * y + b * B) * c + (-a * B - b * y) * s);
  if (f <= D.needleMin) { f = D.needleMin; v = Math.max(0, v); }
  if (f >= D.needleMax) { f = D.needleMax; v = Math.min(0, v); }
  return {fraction: f, velocity: v};
}

export const standardStep = (reading, input, seconds) =>
  reading + (input - reading) * (-Math.expm1(-seconds / D.standardTau));
