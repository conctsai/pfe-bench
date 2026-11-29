import {clamp,rayTransfer} from './physics.js';
import {diskShape} from './pupil-physics.js';
import {C} from './conjugate-geometry.js';

// A point q on the real object illuminates pupil coordinate p. Both lenses
// are positive. Image coordinates reverse sign, as in the original Kepler.
export function imageRay(q,p,u,v,f) {
  const incoming=(p-q)/u;
  return p+v*(incoming-p/f);
}
function diskCDF(t) {
  if(t<=-1)return 0;
  if(t>=1)return 1;
  return .5+(Math.asin(t)+t*Math.sqrt(1-t*t))/Math.PI;
}

// Exact 1-D marginal of uniform object-slit x circular-pupil rays.
// Its integral is one, not an artist's variable Gaussian blur. The tall slit
// is uniform over the camera's central 8-mm-high crop (checked independently).
export function slitDensity(x,u,v,f,radius=C.apertureRadius,width=C.slitWidth) {
  const h=v/u*width/2;
  const b=Math.abs(1+v/u-v/f)*radius;
  if(b<1e-11)return Math.abs(x)<h ? 1/(2*h) : 0;
  return (diskCDF((x+h)/b)-diskCDF((x-h)/b))/(2*h);
}
// Fixed ground-glass / camera PSF, sigma 18 micrometres. Normal-distribution
// quadrature; this filter is independent of focus and of the specimen.
const SCREEN_PSF = [[0,.5333333333333333],
  [-1.355626179974266,.2220759220056126],[1.355626179974266,.2220759220056126],
  [-2.856970013872806,.0112574113277207],[2.856970013872806,.0112574113277207]];
export function observeConjugate(f,object,lens,screen,lit) {
  const u=lens-object,v=screen-lens;
  const pitchMM=2*C.screenHalfMM/(C.screenSamples-1);
  const raw=Array(C.screenSamples).fill(0);
  if(lit)for(let i=0;i<raw.length;i++) {
    const x=-C.screenHalfMM+i*pitchMM;
    for(const [node,weight] of SCREEN_PSF)for(const sub of [-.375,-.125,.125,.375])
      raw[i]+=weight/4*slitDensity(x+sub*pitchMM-node*.018,u,v,f);
  }
  const peak=Math.max(...raw,1e-30);
  return {kind:'slit',halfMM:C.screenHalfMM,pitchMM,
    levels:raw.map(x=>Math.round(255*clamp(x/peak,0,1)))};
}

// A single UNCALIBRATED collimated point, viewed by an infinity-focused
// camera. It supplies an afocality check, not an angular-spacing measurement.
export function observeInfinity(fo,fe,L,lit) {
  const t=rayTransfer(fo,fe,L);
  const a=Math.abs(C.relayF*t.C)*C.apertureRadius;
  const b=Math.abs(C.relayF*t.D)*C.pointAngle;
  const pitchMM=C.spotHalfMM/700,levels=[];
  for(let i=0;i<=1000;i++) {
    let level=0;
    if(lit)for(const sub of [-.375,-.125,.125,.375])
      level+=diskShape(Math.abs(i+sub)*pitchMM,a,b)/4;
    levels.push(Math.round(255*level));
  }
  return {kind:'spot',halfMM:C.spotHalfMM,pitchMM,levels};
}

// Overdamped stage: b*dx/dt = clip(K*(command-x), +/-Fmax).
// tau=b/K, speed=Fmax/b. Exact integration of the saturated and exponential
// branches makes motion independent of frame rate and wait partitioning.
// The sub-micrometre encoder deadband represents the controller's hold mode.
export function servoPosition(x,command,speed,dt,tau=C.servoTau) {
  const error=command-x,sign=Math.sign(error),distance=Math.abs(error);
  if(!distance||!dt)return x;
  const knee=speed*tau;
  const cruise=Math.max(0,(distance-knee)/speed);
  let remaining;
  if(dt<cruise)remaining=distance-speed*dt;
  else remaining=Math.min(distance,knee)*Math.exp(-(dt-cruise)/tau);
  return remaining<=C.settleMM ? command : command-sign*remaining;
}

// No procedural gates: the released magnitude-only tolerance is unchanged.
export function acceptsConjugateMagnitude(M,fo,fe) {
  const actual=Math.abs(fo/fe);
  return Math.abs(M-actual)<=Math.max(.12,.04*actual);
}
