// Hardware specifications, not droplet/charge-dependent settings. SI except knobs.
export const REVERSAL = Object.freeze({
 id:'field-reversal', title:'BIPOLAR COMMUTATOR', minV:30, maxV:800,
 coarse:25, fine:.2, resolution:.1, seriesR:20e6, filterC:47e-12,
 bleedR:100e6, transferTime:.12, contactBreak:.03, contactMake:.09,
});
export const SUSPENSION = Object.freeze({
 id:'suspension', title:'GUARDED NULL BALANCE', minV:0, maxV:600,
 coarse:10, fine:.1, resolution:.01, seriesR:120e6, filterC:1e-9,
 groundR:1e6,
});
export const EPS0=8.8541878128e-12, PLATE_RADIUS=.030;
export const capacitance = (gap, apparatus) => EPS0*Math.PI*PLATE_RADIUS**2/gap+apparatus.filterC;
// The exact solution of C dU/dt = (Udrive-U)/R, including the interval average
// used in qE. This avoids a false force impulse at a commutator operation.
export function rcInterval(start, drive, tau, dt) {
 const decay=Math.exp(-dt/tau), fraction=-Math.expm1(-dt/tau);
 return {end:drive+(start-drive)*decay, mean:drive+(start-drive)*tau/dt*fraction};
}
export function commutatorContact(position, apparatus=REVERSAL) {
 const t=position*apparatus.transferTime;
 return t<apparatus.contactBreak ? -1 : t<apparatus.contactMake ? 0 : 1;
}
// Independent inversions are tested in physics.test.mjs. These functions use
// readings only; no true drop radius, charge count or elementary charge.
import {radiusFromFall,drag,airDensity,G} from './physics.js';
export function reversalCharge(down,up,V,known) {
 const fall=(down-up)/2;
 if(!(fall>0&&up>0&&V>0)) throw Error('Reversal requires falling and rising at equal nonzero |V|');
 const radius=radiusFromFall(fall,known), beta=drag(radius,known.temperature,known.pressure);
 return {fall,radius,beta,q:beta*known.gap*(down+up)/(2*V)};
}
export function suspensionCharge(fall,V0,known) {
 const radius=radiusFromFall(fall,known);
 const weight=4*Math.PI*radius**3/3*(known.oilDensity-airDensity(known.temperature,known.pressure))*G;
 return {radius,weight,q:weight*known.gap/V0};
}
