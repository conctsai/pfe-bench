import {G} from './geometry.js';
export const rad = d => d * Math.PI / 180;
export const deg = r => r * 180 / Math.PI;
export const clamp = (v,lo,hi) => Math.max(lo,Math.min(hi,v));
export const wrapDeg = d => ((d + 180) % 360 + 360) % 360 - 180;
export const quantize = (v,q) => Number((Math.round(v/q)*q).toFixed(8));

// Biot–Savart on the common axis. Pair separation is the distance of centers.
export function coilConstantUT(variant) {
 const {turns:N,radiusM:R,separationM:s} = G.forms[variant];
 return s === 0 ? 1e6*G.mu0*N/(2*R)
  : 1e6*G.mu0*N*R*R / Math.pow(R*R+s*s/4,1.5);
}
export function localField(fieldUT,declinationDeg,azimuthDeg,currentA,variant) {
 const a = rad(declinationDeg-azimuthDeg);
 return {x:fieldUT*Math.sin(a)+coilConstantUT(variant)*currentA,
  y:fieldUT*Math.cos(a)};
}
export function equilibriumDeg(fieldUT,declinationDeg,azimuthDeg,currentA,variant) {
 const b = localField(fieldUT,declinationDeg,azimuthDeg,currentA,variant);
 return deg(Math.atan2(b.x,b.y));
}
export function targetCurrent(state,device) {
 if (!state.power) return 0;
 const gain = device.currentGain * (state.polarity === -1 ? device.reverseGain : 1);
 return state.polarity * state.currentSettingA * gain;
}

// Damped magnetic dipole: J θ'' = m(Bx cos θ − By sin θ) − c θ'.
// m/J is chosen so the small-angle frequency at 30 µT is 3.8 rad/s.
// RK4 integrates real elapsed time; neither knobs nor reads silently settle it.
export function settle(state,seconds,device) {
 if (seconds === 0) return;
 const n = Math.ceil(seconds/.0125), dt = seconds/n;
 const target = targetCurrent(state,device);
 let y = [state.currentA,rad(state.needleAngleDeg),rad(state.needleVelocityDegS)];
 const f = ([I,a,v]) => {
  const b = localField(device.fieldUT,device.declinationDeg,state.azimuthDeg,I,state.variant);
  return [(target-I)/G.sourceTauS,v,
   G.needleOmega**2/30*(b.x*Math.cos(a)-b.y*Math.sin(a))-2*G.needleDamping*G.needleOmega*v];
 };
 const plus = (a,b,k) => a.map((x,i)=>x+k*b[i]);
 for (let j=0;j<n;j++) {
  const k1=f(y),k2=f(plus(y,k1,dt/2)),k3=f(plus(y,k2,dt/2)),k4=f(plus(y,k3,dt));
  y=y.map((x,i)=>x+dt/6*(k1[i]+2*k2[i]+2*k3[i]+k4[i]));
 }
 state.currentA=y[0]; state.needleAngleDeg=wrapDeg(deg(y[1]));
 state.needleVelocityDegS=deg(y[2]);
}

// Every value here appears on a real instrument face; no magnetic target is exposed.
export function meterReading(state) {
 return {
  currentA:quantize(state.currentA,G.currentQuantumA),
  angleDeg:quantize(wrapDeg(state.needleAngleDeg),G.angleQuantumDeg),
  azimuthDeg:quantize(state.azimuthDeg,G.azimuthQuantumDeg),
  power:state.power, polarity:state.polarity,
  stable:Math.abs(state.needleVelocityDegS)<.03,
  coilConstantUT:quantize(coilConstantUT(state.variant),.01)
 };
}
