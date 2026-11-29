import {G} from './geometry.js';

export const clamp = (x,lo,hi) => Math.max(lo,Math.min(hi,x));
export const quantize = (x,q) => Number((Math.round(x/q)*q).toPrecision(14));

export function poiseuilleFlow(dpPa, radiusM, lengthM, viscosity) {
 return Math.PI * radiusM**4 * dpPa / (8 * viscosity * lengthM);
}
export function reynolds(flowM3S, radiusM, viscosity, density=G.densityKgM3) {
 return 2*density*Math.abs(flowM3S)/(Math.PI*radiusM*viscosity);
}
export function darcyFactor(Re) {
 if (Re<=0) return 0;
 const laminar=64/Re;
 if (Re<=G.reynoldsLimit) return laminar;
 const t=clamp((Re-G.reynoldsLimit)/(4000-G.reynoldsLimit),0,1);
 const blend=t*t*(3-2*t);
 return laminar*(1-blend)+.3164/Re**.25*blend;
}
export function pressureDrop(flowM3S, tube, viscosity) {
 if (!flowM3S) return 0;
 const velocity=Math.abs(flowM3S)/(Math.PI*tube.radiusM**2);
 const Re=reynolds(flowM3S,tube.radiusM,viscosity);
 return Math.sign(flowM3S)*darcyFactor(Re)*tube.lengthM/(2*tube.radiusM)
  *G.densityKgM3*velocity**2/2;
}
export function flowAtPressure(dpPa,tube,viscosity) {
 const laminar=poiseuilleFlow(dpPa,tube.radiusM,tube.lengthM,viscosity);
 if (reynolds(laminar,tube.radiusM,viscosity)<=G.reynoldsLimit) return laminar;
 let lo=0, hi=Math.abs(laminar);
 for(let i=0;i<48;i++) {
  const mid=(lo+hi)/2;
  if(pressureDrop(mid,tube,viscosity)<Math.abs(dpPa))lo=mid;
  else hi=mid;
 }
 return Math.sign(dpPa)*(lo+hi)/2;
}

// Exact first-order regulator transient; analytic laminar volume integral.
export function flowInterval(p0,setpoint,dt,tube,viscosity,drive=null,timeS=0) {
 // The released arithmetic is retained verbatim for an uncalibrated instrument.
 if(drive)return forcedFlowInterval(p0,setpoint,dt,tube,viscosity,drive,timeS);
 const e=Math.exp(-dt/G.pressureTauS);
 const pressurePa=setpoint+(p0-setpoint)*e;
 const largest=Math.max(Math.abs(p0),Math.abs(setpoint));
 const qmax=poiseuilleFlow(largest,tube.radiusM,tube.lengthM,viscosity);
 let volumeM3;
 if(reynolds(qmax,tube.radiusM,viscosity)<=G.reynoldsLimit) {
  const integratedP=setpoint*dt+(p0-setpoint)*G.pressureTauS*(1-e);
  volumeM3=poiseuilleFlow(integratedP,tube.radiusM,tube.lengthM,viscosity);
 } else {
  // Composite midpoint quadrature only for the empirical transition branch.
  const n=Math.max(1,Math.ceil(dt/.025)), h=dt/n;
  volumeM3=0;
  for(let i=0;i<n;i++) {
   const p=setpoint+(p0-setpoint)*Math.exp(-(i+.5)*h/G.pressureTauS);
   volumeM3+=flowAtPressure(p,tube,viscosity)*h;
  }
 }
 return {pressurePa,volumeML:volumeM3*1e6};
}

// Particular solution of dp/dt=(g SET (1+a sin(ωt+φ))-p)/τ.
// SET changes never reset p or the source clock. These are physical functions,
// not read channels: neither the pressure integral nor drive calibration is public.
export function periodicPressure(setpoint,drive,timeS) {
 const {sourceGain:g=1,rippleFraction:a=0,ripplePeriodS:T=13,ripplePhaseDeg:phase=0}=drive;
 const w=2*Math.PI/T,k=w*G.pressureTauS,angle=w*timeS+phase*Math.PI/180;
 return g*setpoint*(1+a*(Math.sin(angle)-k*Math.cos(angle))/(1+k*k));
}
export function pressureInterval(p0,setpoint,dt,drive,timeS=0) {
 if(dt===0)return {pressurePa:p0,integratedPaS:0};
 const {sourceGain:g=1,rippleFraction:a=0,ripplePeriodS:T=13,ripplePhaseDeg:phase=0}=drive;
 const w=2*Math.PI/T,k=w*G.pressureTauS,B=g*setpoint;
 const angle=w*timeS+phase*Math.PI/180,half=w*dt/2;
 const oneMinus=-Math.expm1(-dt/G.pressureTauS);
 const H=B*a/(1+k*k),f0=Math.sin(angle)-k*Math.cos(angle),g0=Math.cos(angle)+k*Math.sin(angle);
 const sh=Math.sin(half),sinc=Math.abs(half)<1e-5?1-half*half/6+half**4/120:sh/half;
 const pressurePa=p0+(B-p0)*oneMinus+H*(f0*(oneMinus-2*sh*sh)+g0*Math.sin(2*half));
 let integratedPaS;
 if(dt<.001) {
  // Stable cancellation-free small-interval form, including p0=SET=0 and
  // starting from zero under a nonzero drive (volume then scales as dt²).
  const x=dt/G.pressureTauS,D=G.pressureTauS*x*x*(.5-x/6+x*x/24-x**3/120+x**4/720);
  const u=2*half,sincMinusOne=-u*u/6+u**4/120-u**6/5040;
  integratedPaS=p0*G.pressureTauS*oneMinus+(B+H*f0)*D+H*dt*(f0*sincMinusOne+g0*half*sinc*sinc);
 } else integratedPaS=B*dt+H*dt*sinc*(Math.sin(angle+half)-k*Math.cos(angle+half))
  +(p0-(B+H*f0))*G.pressureTauS*oneMinus;
 return {pressurePa,integratedPaS};
}
export function sourcePressure(setpoint,drive,timeS) {
 return (drive.sourceGain??1)*setpoint*(1+(drive.rippleFraction??0)*Math.sin(2*Math.PI*timeS/(drive.ripplePeriodS??13)+(drive.ripplePhaseDeg??0)*Math.PI/180));
}
function forcedFlowInterval(p0,setpoint,dt,tube,viscosity,drive,timeS) {
 const end=pressureInterval(p0,setpoint,dt,drive,timeS);
 // A positive first-order filter cannot exceed the initial/forcing envelope.
 // Absolute values also make this bound safe for signed reverse-flow unit tests.
 const bound=Math.max(Math.abs(p0),Math.abs((drive.sourceGain??1)*setpoint)*(1+Math.abs(drive.rippleFraction??0)));
 const qbound=poiseuilleFlow(bound,tube.radiusM,tube.lengthM,viscosity);
 let volumeM3=0;
 if(reynolds(qbound,tube.radiusM,viscosity)<=G.reynoldsLimit) {
  volumeM3=poiseuilleFlow(end.integratedPaS,tube.radiusM,tube.lengthM,viscosity);
 } else if(dt>0) {
  // Four-point Gauss-Legendre per <=0.1 s panel. Only the documented empirical
  // Darcy transition needs quadrature; p itself is always the analytic solution.
  const nodes=[-.8611363115940526,-.3399810435848563,.3399810435848563,.8611363115940526];
  const weights=[.3478548451374538,.6521451548625461,.6521451548625461,.3478548451374538];
  const n=Math.ceil(dt/.1),h=dt/n;
  for(let i=0;i<n;i++)for(let j=0;j<4;j++) {
   const t=(i+.5+.5*nodes[j])*h;
   volumeM3+=weights[j]*h/2*flowAtPressure(pressureInterval(p0,setpoint,t,drive,timeS).pressurePa,tube,viscosity);
  }
 }
 return {pressurePa:end.pressurePa,volumeML:volumeM3*1e6};
}

// These values are exactly those printed on the two physical displays.
// No inferred viscosity, unquantized flow or hidden specimen value is exposed.
export function displayReading(state) {
 return {
  pressurePa:quantize(state.pressureIndicationPa??state.pressurePa,G.pressureResolutionPa),
  setpointPa:quantize(state.setpointPa,G.pressureResolutionPa),
  volumeML:quantize(state.volumeML,G.volumeResolutionML),
  elapsedS:quantize(state.elapsedS,G.timeResolutionS),
  collecting:state.collecting, draining:state.draining,
  full:state.full, timerOver:state.timerOver,
  stable:state.pressureStable??(Math.abs(state.pressurePa-state.setpointPa)<=2),
  checkLinearity:(state.pressureIndicationPa??state.pressurePa)>1500
 };
}
