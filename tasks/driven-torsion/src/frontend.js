import {G} from './geometry.js';
import {photodiodeSignal,adcVoltage} from './sensor.js';

// Actual installation values, independent of the specimen/target RNG.
// The plate gives nominal LP capacitors and trim range. These values are NOT
// a calibration API for the policy; the shared-path REF input measures them.
const trim=.60,capScale={A:1.18,B:.84};
const conditioned=v=>G.frontend.biasV+trim*(v-G.frontend.biasV);
export function timeConstants(channel) {
 const c=G.frontend[channel];
 return {low:c.lowR*c.lowC*capScale[channel],coupling:c.coupleR*c.coupleC};
}
// Fixed circuit coefficients are factored once, not allocated at every RK4 stage.
const branches=[['A','voltageA'],['B','voltageB']].map(([channel,key])=>
 ({channel,key,...timeConstants(channel)}));
export function createFrontend(angleRad) {
 const u=photodiodeSignal(angleRad),a=conditioned(u.voltageA),b=conditioned(u.voltageB);
 return {A:{low:a,baseline:a},B:{low:b,baseline:b}};
}
// Both HEAD and REF traverse this same attenuator and buffered RC network.
// Low and coupling capacitor states persist through source/RUN/HOLD changes.
export function advanceFrontend(front,begin,mid,end,dt) {
 for(const tau of branches) {
  const {channel,key}=tau,p=front[channel],x=p.low,z=p.baseline;
  const u0=conditioned(begin[key]),um=conditioned(mid[key]),ue=conditioned(end[key]);
  const k1x=(u0-x)/tau.low,k1z=(x-z)/tau.coupling;
  const x2=x+dt*k1x/2,z2=z+dt*k1z/2;
  const k2x=(um-x2)/tau.low,k2z=(x2-z2)/tau.coupling;
  const x3=x+dt*k2x/2,z3=z+dt*k2z/2;
  const k3x=(um-x3)/tau.low,k3z=(x3-z3)/tau.coupling;
  const x4=x+dt*k3x,z4=z+dt*k3z;
  const k4x=(ue-x4)/tau.low,k4z=(x4-z4)/tau.coupling;
  p.low+=dt*(k1x+2*k2x+2*k3x+k4x)/6;
  p.baseline+=dt*(k1z+2*k2z+2*k3z+k4z)/6;
 }
}
export function frontendVoltages(front) {
 return {voltageA:adcVoltage(G.frontend.biasV+front.A.low-front.A.baseline),
  voltageB:adcVoltage(G.frontend.biasV+front.B.low-front.B.baseline)};
}
