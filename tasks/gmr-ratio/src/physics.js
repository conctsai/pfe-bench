// gmr-ratio/physics.js
// Reduced reversible hard-axis model: no hysteresis, domains or heating.
// Experimental context: SYSU A3; College Physics 2012, V31 I2, p37.
// Electrical units: A, ohm, mA, mV; field mT; time seconds.
import {G} from './geometry.js';

export const MU0 = 4 * Math.PI * 1e-7;
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const FIELD_MT_PER_A = 1000 * MU0 * G.turnCount /
 (2 * Math.hypot(G.coilRadiusMM / 1000, G.coilLengthMM / 2000));

export const fieldFromCurrent = amperes => FIELD_MT_PER_A * amperes;

// The Hall chip is displaced axially from the sample. Its output is
// calibrated back to the central sample plane using the finite coil model.
const halfLengthM=G.coilLengthMM/2000;
const radiusM=G.coilRadiusMM/1000;
const probeZM=G.hallAxialOffsetMM/1000;
const endProjection=z=>z/Math.hypot(radiusM,z);
export const HALL_FIELD_RATIO=(
 endProjection(probeZM+halfLengthM)-endProjection(probeZM-halfLengthM)
)/(2*endProjection(halfLengthM));

export function resistance(fieldMT, p, variant) {
 const m = clamp((fieldMT - p.B0) / p.Bs, -1, 1);
 const cosRelative = variant === 'spin-valve' ? m : 2 * m * m - 1;
 return p.RP * (1 + p.g * (1 - cosRelative) / 2);
}

export function sampleVoltage(fieldMT, p, variant) {
 return G.senseMA * resistance(fieldMT, p, variant);
}

// Exact first-order sensor response to c0+c1 exp(-t/tau)+c2 exp(-2t/tau).
// Coil and sensors intentionally share tau, making every segment analytic.
function filtered(y, c0, c1, c2, seconds) {
 const u = seconds / G.sensorTauS;
 if (u > 745) return c0; // Also handles finite seconds whose quotient overflows.
 const e = Math.exp(-u), oneMinusE = -Math.expm1(-u);
 return y * e + c0 * oneMinusE + c1 * u * e + c2 * e * oneMinusE;
}

/**
 * Private dynamical values are unrounded. p is supplied by the world's closure.
 * The sample sees the actual coil field; Hall and voltage readouts then settle.
 * Crossing either saturation boundary splits the voltage integral exactly.
 */
export function settle(d, commandA, senseOn, seconds, p, variant) {
 if (seconds === 0) return {...d};
 const b0 = fieldFromCurrent(d.currentA);
 const bt = fieldFromCurrent(commandA);
 const decay = Math.exp(-seconds / G.coilTauS);
 const currentA = commandA + (d.currentA - commandA) * decay;
 const hallMT = filtered(d.hallMT, HALL_FIELD_RATIO*bt, HALL_FIELD_RATIO*(b0-bt), 0, seconds);
 let voltageMV = null;

 if (senseOn) {
  voltageMV = d.voltageMV ?? 0;
  const cuts = [0, seconds];
  if (b0 !== bt) {
   for (const edge of [p.B0 - p.Bs, p.B0 + p.Bs]) {
    const ratio = (edge - bt) / (b0 - bt);
    if (ratio > 0 && ratio < 1) {
     const crossing = -G.coilTauS * Math.log(ratio);
     if (crossing > 0 && crossing < seconds) cuts.push(crossing);
    }
   }
  }
  cuts.sort((a, b) => a - b);
  for (let i = 1; i < cuts.length; i++) {
   const start = cuts[i - 1], dt = cuts[i] - start;
   const bs = bt + (b0 - bt) * Math.exp(-start / G.coilTauS);
   const bm = bt + (bs - bt) * Math.exp(-dt / (2 * G.coilTauS));
   const midpointM = (bm - p.B0) / p.Bs;
   let c0, c1 = 0, c2 = 0;

   if (Math.abs(midpointM) >= 1) {
    c0 = sampleVoltage(bm, p, variant);
   } else {
    const a = (bt - p.B0) / p.Bs, dM = (bs - bt) / p.Bs;
    const scale = G.senseMA * p.RP;
    if (variant === 'spin-valve') {
     c0 = scale * (1 + p.g / 2 - p.g * a / 2);
     c1 = -scale * p.g * dM / 2;
    } else {
     c0 = scale * (1 + p.g - p.g * a * a);
     c1 = -2 * scale * p.g * a * dM;
     c2 = -scale * p.g * dM * dM;
    }
   }
   voltageMV = filtered(voltageMV, c0, c1, c2, dt);
  }
 }
 return {currentA, hallMT, voltageMV};
}
