import {G} from './geometry.js';

export const clamp = (v,lo,hi) => Math.max(lo,Math.min(hi,v));
export const quantize = (v,q) => Math.round(v/q)*q;
export const wrap360 = d => ((d%360)+360)%360;
export const signedDelta = (a,b) => ((a-b+540)%360+360)%360-180;
export const pathMeters = xMm => G.passes*xMm/1000;

// Phase lag of the intensity envelope, not the optical carrier phase.
// The roof reflector and electronics contribute only a fixed delay/intercept.
export function phaseDegrees(xMm,frequencyMHz,medium) {
 if (!(medium.speedMps>0 && frequencyMHz>0 && xMm>=0)) throw Error('Unphysical propagation');
 const delayS=pathMeters(xMm)/medium.speedMps+medium.fixedDelayNs*1e-9;
 return wrap360(360*frequencyMHz*1e6*delayS+medium.offsetDeg);
}
export function steadyPhasor(xMm,frequencyMHz,power,medium) {
 if (!power) return {i:0,q:0};
 const phi=phaseDegrees(xMm,frequencyMHz,medium)*Math.PI/180;
 // Beer-Lambert attenuation of the detected modulation voltage.
 const voltage=.85*Math.exp(-medium.attenuationPm*pathMeters(xMm));
 return {i:voltage*Math.cos(phi),q:voltage*Math.sin(phi)};
}
export function settlePhasor(current,target,seconds) {
 if (!Number.isFinite(seconds)||seconds<0) throw Error('Invalid integration time');
 const decay=Math.exp(-seconds/G.phase.tauS);
 return {i:target.i+(current.i-target.i)*decay,q:target.q+(current.q-target.q)*decay};
}
export function phasorReading(current,target,power,relativeZeroDeg=null) {
 const amplitude=Math.hypot(current.i,current.q);
 const targetAmplitude=Math.hypot(target.i,target.q);
 const signal=power&&amplitude>=.06;
 const locked=signal&&Math.hypot(current.i-target.i,current.q-target.q)<.001*Math.max(.06,targetAmplitude);
 const absoluteDeg=wrap360(quantize(wrap360(Math.atan2(current.q,current.i)*180/Math.PI),G.phase.resolutionDeg));
 const phaseDeg=relativeZeroDeg===null?absoluteDeg:
  quantize(signedDelta(absoluteDeg,relativeZeroDeg),G.phase.resolutionDeg);
 return {
  power, locked, mode:relativeZeroDeg===null?'ABS':'REL',
  phaseDeg:signal?Number(phaseDeg.toFixed(1)):null,
  signalMv:power?Math.round(amplitude*1000):0,
  status:!power?'OFF':!signal?'NO SIGNAL':locked?'LOCKED':'SETTLING'
 };
}
