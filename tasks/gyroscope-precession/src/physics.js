import {G, layoutFor, envelopeClearances, radians} from './geometry.js';

export const TAU=2*Math.PI;
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function quantize(x,q) { return Number.isFinite(x)?Number((Math.round(x/q)*q).toPrecision(12)):null; }
export const rpmToRad = rpm => rpm*TAU/60;
export const torque = (massKg,leverM,g=G.gravity) => massKg*g*leverM;
export const slowPrecession = (moment,spinRadS,inertia) => moment/(inertia*spinRadS);
export const inferInertia = (massKg,leverM,rpm,periodS,turns=1) =>
 torque(massKg,leverM)*60*periodS/(TAU*TAU*Math.abs(rpm)*turns);
export const annularInertia=(mass,inner,outer)=>mass*(inner*inner+outer*outer)/2;

// The opaque, statically balanced rotor contains a seeded annular ballast.
// Only the closure in world.js keeps these specimen parameters.
export function specimenForSeed(seed,variant) {
 let s=seed>>>0;
 s=(s+0x6d2b79f5)>>>0;
 let x=Math.imul(s^(s>>>15),s|1);
 x^=x+Math.imul(x^(x>>>7),x|61);
 const u=((x^(x>>>14))>>>0)/4294967296;
 const l=layoutFor(variant), m=G.mechanics;
 const r=l.rotorRadius/1000, b=m.rotorBore/1000, w=m.rotorWidth/1000;
 const density=(variant==='bench'?5400:5900)+2800*u;
 const mass=density*Math.PI*(r*r-b*b)*w;
 return Object.freeze({
  inertia:annularInertia(mass,b,r),
  // A fixed brass trim collar on the negative axle. Its gravitational
  // torque belongs to the pitched assembly, not to the movable load.
  trimMass:.022+.008*u,trimX:-.05,trimDensity:8500,trimLength:.008,
  tachZero:83+Math.round(60*u),drivePhase:2*Math.PI*u,
  transverseRotor:mass*(3*(r*r+b*b)+w*w)/12,
 });
}

export function driveStep(rpm,target,dt) {
 const e=Math.exp(-dt/G.spin.tau);
 return {rpm:target+(rpm-target)*e,
  turns:(target*dt+(rpm-target)*G.spin.tau*(1-e))/60};
}

// Linearised heavy symmetric top about a horizontal axle. At release H_z=0:
// J beta'' + 2 gamma J beta' + L^2 beta/J = -tau,
// psi'=-L beta/J. The pitch dashpot dissipates nutation, not spin or yaw.
// Exact damped-oscillator propagation avoids time-step-created precession.
export function nutationStep(beta,betaRate,L,J,moment,dt) {
 const nu2=(L/J)**2, gamma=G.dampingRate;
 if(!(nu2>gamma*gamma)) throw Error('Spin is below the supported gyroscopic regime');
 const q=Math.sqrt(nu2-gamma*gamma), equilibrium=-moment*J/(L*L);
 const x=beta-equilibrium, e=Math.exp(-gamma*dt), c=Math.cos(q*dt), s=Math.sin(q*dt);
 const nextX=e*(x*c+(betaRate+gamma*x)*s/q);
 const rate=e*(betaRate*c-(gamma*betaRate+nu2*x)*s/q);
 const integralX=(betaRate-rate-2*gamma*(nextX-x))/nu2;
 return {beta:equilibrium+nextX,betaRate:rate,
  yawDelta:moment/L*dt-L/J*integralX,
  equilibrium, amplitude:Math.hypot(nextX,(rate+gamma*nextX)/q)};
}

// A single physical encoder index, either direction; excludes the old endpoint.
export function indexCrossings(from,to) {
 const crossings=[];
 if(to>from) {
  for(let k=Math.floor(from/TAU)+1;k*TAU<=to;k++) crossings.push((k*TAU-from)/(to-from));
 } else if(to<from) {
  for(let k=Math.ceil(from/TAU)-1;k*TAU>=to;k--) crossings.push((k*TAU-from)/(to-from));
 }
 return crossings;
}

export function pitchStopClearance(tiltRad) {
 const m=G.mechanics, r=m.pitchStopRadius, pin=m.pitchStopPinRadius;
 const fixedAngle=radians(G.tiltLimitDeg)+2*Math.asin(pin/r);
 return Math.min(...[-1,1].map(sign=>
  2*r*Math.abs(Math.sin((sign*fixedAngle-tiltRad)/2))-2*pin));
}

// All entries are distances between actual mesh envelopes, not requested travel.
// Intended shaft/bore joints are represented by their radial running clearances.
export function createContactRecorder(variant,trimSpec=specimenForSeed(1,variant)) {
 let samples=0, maximumMm=0, minimumMm=Infinity;
 const pairMinima={};
 function sample(leverMm,tiltRad) {
  const m=G.mechanics,l=layoutFor(variant),x=trimSpec.trimX*1000,h=trimSpec.trimLength*500;
  const R=Math.sqrt(trimSpec.trimMass/(trimSpec.trimDensity*Math.PI*trimSpec.trimLength)+(m.shaftBore/1000)**2)*1000;
  const depth=(Math.abs(x)+h)*Math.abs(Math.sin(tiltRad))+R*Math.abs(Math.cos(tiltRad));
  const gaps={...envelopeClearances(variant,leverMm,tiltRad),pitch_stop:pitchStopClearance(tiltRad),
   trim_bore_to_axle:m.shaftBore-m.shaftRadius,
   trim_to_negative_bearing:Math.abs(x)-h-(m.bearingX+m.bearingWidth/2),
   trim_to_fixed_sleeve:Math.abs(x+65)-h-3,
   trim_to_rotor_face:Math.abs(x)-h-m.rotorWidth/2,
   trim_to_pitch_guard:Math.abs(x)-h-m.ringDepth/2,
   trim_to_pitch_deck:m.deckDrop-m.deckThickness/2-depth,
   trim_to_azimuth_scale:m.deckDrop-5-depth,
   trim_to_console:l.pivot[2]-depth-(Math.max(l.tach.top,l.timer.top)+18)};
  for(const [pair,gap] of Object.entries(gaps)) {
   pairMinima[pair]=Math.min(pairMinima[pair]??Infinity,gap);
   minimumMm=Math.min(minimumMm,gap);
   maximumMm=Math.max(maximumMm,-gap,0);
  }
  samples++;
 }
 function report() {
  return {max_recorded_penetration:maximumMm/1000,
   max_recorded_penetration_mm:maximumMm,
   penetration_unit:'m',geometry_unit:'mm',
   contact_samples:samples,minimum_clearance_mm:minimumMm,
   pair_minimum_clearance_mm:{...pairMinima}};
 }
 return {sample,report};
}
