import {G} from './design-geometry.js';
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const TAU=2*Math.PI;

// Impulse response of a critically damped acoustic/microphone pair of poles.
// The normalization is a voltage sensitivity, not a flight-time adjustment.
export function mouthImpulse(t,tau=.00016) {
 if(t<=0 || t>tau*40)return 0;
 const u=t/tau;return u*Math.exp(1-u);
}
export function tubeVoltage(t,events,{c,lengthM,attenuation=.08,closed=.98,open=-.60}) {
 let voltage=0;
 for(const e of events) {
  const u=t-e.time;
  voltage+=e.level*mouthImpulse(u);
  // Characteristics of the 1-D wave equation. Rigid-end pressure reflection
  // is positive (0.98 includes seal loss); the resistively screened opening
  // has load Z/4, hence r=(1/4-1)/(1/4+1)=-0.60. The microphone sees
  // incident+reflected pressure at the same mouth plane. Loads are specified
  // as impedance ratios; dispersion within the low-frequency band is ignored.
  const roundTrip=2*lengthM/c;
  const first=Math.max(1,Math.ceil((u-.0064)/roundTrip)),last=Math.floor(u/roundTrip);
  for(let n=first;n<=last;n++) {
   const distance=2*n*lengthM;
   voltage+=e.level*(1+open)*closed**n*open**(n-1)
    *Math.exp(-attenuation*distance)*mouthImpulse(u-distance/c);
  }
 }
 return voltage;
}

export const strikeDelay=()=>Math.PI/(2*G.strikerOmega);
export const strikerDuration=()=>strikeDelay()+Math.PI/(2*G.returnOmega);
export function strikerPosition(age) {
 if(age<0||age>=strikerDuration())return 0;
 if(age<strikeDelay())return G.strikerStroke*(1-Math.cos(G.strikerOmega*age));
 // Perfectly inelastic contact at the upper stop, then return-spring release.
 return G.strikerStroke*Math.cos(G.returnOmega*(age-strikeDelay()));
}

// Overdamped motor: viscous torque balance v=min(vmax, |error|/tau).
// Exact solution, so subdividing a wait for a video frame does not alter travel.
export function motorPosition(plan,t) {
 const d=plan.target-plan.x0,sign=Math.sign(d),u=Math.max(0,t-plan.time);
 const knee=G.motorSpeed*G.motorTau;
 const ramp=Math.max(0,(Math.abs(d)-knee)/G.motorSpeed);
 if(u<ramp)return plan.x0+sign*G.motorSpeed*u;
 const remaining=Math.min(Math.abs(d),knee)*Math.exp(-(u-ramp)/G.motorTau);
 return clamp(plan.target-sign*remaining,G.minRange,G.maxRange);
}

// Convolution of two identical damped piezo impulse responses. The pulser's
// CH1 monitor passes a matched receiver-band filter; CH2 has that filter in
// its physical receiving piezo. There is no unknown electronic time offset.
const omega=TAU*40000,gamma=omega/4,wd=Math.sqrt(omega*omega-gamma*gamma);
function rawBurst(t){return Math.exp(-gamma*t)*(Math.sin(wd*t)-wd*t*Math.cos(wd*t));}
let normalization=0;
for(let i=0;i<2000;i++)normalization=Math.max(normalization,Math.abs(rawBurst(i*1e-7)));
export function burstImpulse(t) {
 if(t<=0||t>.00035)return 0;
 return rawBurst(t)/normalization;
}
// Seven-point disk cubature: exact area, radial second and fourth moments.
export function apertureNodes(radius=.003) {
 const out=[[0,0,.25]];
 for(let j=0;j<6;j++){const a=TAU*j/6;out.push([radius*Math.sqrt(2/3)*Math.cos(a),radius*Math.sqrt(2/3)*Math.sin(a),.125]);}
 return out;
}
export function pulsePaths(rangeMm,lateralMm) {
 const nodes=apertureNodes(),paths=[],x=rangeMm/1000,y=lateralMm/1000;
 for(const [ay,az,aw]of nodes)for(const [by,bz,bw]of nodes) {
  const r=Math.hypot(x,y+by-ay,bz-az),cos=x/r;
  paths.push({r,weight:aw*bw*cos*cos*.24/r*Math.exp(-.08*r)});
 }
 return paths;
}
export function pulseVoltages(t,events,c,paths,receiver={delay:0,crosstalk:0,reflectance:0},reflected=[]) {
 let ref=0,rx=0;
 for(const e of events) {
  const age=t-e.time;ref+=e.level*burstImpulse(age);
  // Capacitive electrical feedthrough arrives without an acoustic flight.
  rx+=e.level*receiver.crosstalk*burstImpulse(age);
  // The receiver's isolated acquisition chain has a fixed transport delay.
  // A passive plane reflector uses the image-source solution, with exactly
  // the same damped piezo response; no arrival/velocity is precomputed.
  for(const p of paths)rx+=e.level*p.weight*burstImpulse(age-receiver.delay-p.r/c);
  for(const p of reflected)rx+=e.level*receiver.reflectance*p.weight*burstImpulse(age-receiver.delay-p.r/c);
 }
 return [ref,rx];
}
export function adc(voltage,voltsPerDiv) {
 const q=8*voltsPerDiv/4095;
 return clamp(Math.round(voltage/q),-2048,2047)*q;
}
