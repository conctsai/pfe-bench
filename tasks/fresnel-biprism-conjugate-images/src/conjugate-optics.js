import {C} from './conjugate-geometry.js';
import {G} from './geometry.js';
import {createField, deflectionRad} from './physics.js';

const slope=Math.tan(deflectionRad), TAU=2*Math.PI;
const nodes=[.1252334085114689,.3678314989981802,.5873179542866175,
 .7699026741943047,.9041172563704749,.9815606342467192];
const weights=[.2491470458134028,.2334925365383548,.2031674267230659,
 .1600783285433462,.1069393259953184,.0471753363865118];
function integrate(lo,hi,fn) {
 if(hi<=lo)return 0;
 const mid=(lo+hi)/2,half=(hi-lo)/2;
 let sum=0;
 for(let i=0;i<nodes.length;i++)sum+=weights[i]*(fn(mid-half*nodes[i])+fn(mid+half*nodes[i]));
 return half*sum;
}

// Reduced-angle ray matrices: refraction at BOTH spherical surfaces, with
// translation through glass. Surface vertices are x +/- t/2.
export function lensMatrix() {
 const k=(C.lensIndex-1)/C.lensRadius, b=C.lensThickness/C.lensIndex;
 const a=1-b*k, c=-2*k+b*k*k, f=-1/c;
 return {a,b,c,d:a,f,principalInset:f*(1-a)};
}
export function lensSag(r) {
 return C.lensRadius-Math.sqrt(C.lensRadius*C.lensRadius-r*r);
}

export function rayAtEye(s,D,x,shift,u,h,pupilY) {
 const x1=x-C.lensThickness/2, x2=x+C.lensThickness/2;
 const virtualY=u+h*s*slope, theta=(pupilY-virtualY)/x1;
 const q=virtualY+s*theta, L=lensMatrix();
 const exitY=shift+L.a*(pupilY-shift)+L.b*theta;
 const outSlope=L.c*(pupilY-shift)+L.d*theta;
 const y=exitY+(D-x2)*outSlope;
 return {q,exitY,outSlope,y,admitted:h*q>=0&&h*q<=C.prismHalfWidth&&
  Math.abs(pupilY-shift)<=C.pupilRadius&&Math.abs(exitY-shift)<=C.pupilRadius,
  points:[[0,u,C.axisZ],[s,q,C.axisZ],[x1,pupilY,C.axisZ],
   [x2,exitY,C.axisZ],[D,y,C.axisZ]]};
}

function pupil(s,x,shift,u,h) {
 const x1=x-C.lensThickness/2, ys=u+h*s*slope;
 const r=s/x1, k=1-r, L=lensMatrix();
 let lo=Math.max(shift-C.pupilRadius,((h>0?0:-C.prismHalfWidth)-k*ys)/r);
 let hi=Math.min(shift+C.pupilRadius,((h>0?C.prismHalfWidth:0)-k*ys)/r);
 // The rear lens aperture also clips the pencil, including decentring.
 const A=L.a+L.b/x1, off=(1-L.a)*shift-L.b*ys/x1;
 lo=Math.max(lo,(shift-C.pupilRadius-off)/A);
 hi=Math.min(hi,(shift+C.pupilRadius-off)/A);
 return [lo,hi];
}

// Standard erf approximation (absolute error < 1.5e-7). Geometrical pupil
// blur is convolved with a diffraction-limited Gaussian line-spread function.
// This is a paraxial imaging model, not a wave-optics spherical-aberration model.
function erf(x) {
 const sign=x<0?-1:1, z=Math.abs(x), t=1/(1+.3275911*z);
 return sign*(1-(((((1.061405429*t-1.453152027)*t+1.421413741)*t-.284496736)*t+.254829592)*t)*Math.exp(-z*z));
}
function gaussian(x,sigma) {return Math.exp(-.5*(x/sigma)**2)/(Math.sqrt(TAU)*sigma);}

function imageField(s,D,x,shift,lambdaNm) {
 const L=lensMatrix(), x1=x-C.lensThickness/2, v=D-x-C.lensThickness/2;
 const A=L.a+v*L.c, B=L.b+v*L.d;
 const H=A+B/x1, m=-B/x1, offset=(1-A)*shift;
 const pencils=[];
 for(let i=0;i<nodes.length;i++)for(const sign of [-1,1]) {
  const u=sign*nodes[i]*C.slitWidth/2, weight=weights[i]/2;
  for(const h of [-1,1]) {
   const [lo,hi]=pupil(s,x,shift,u,h);
   if(hi<=lo)continue;
   const y0=m*(u+h*s*slope)+offset;
   // A finite slit and a finite pupil, with fixed radiometric exposure. No
   // per-frame contrast normalization and no lens-position/focus snapping.
   const sigma=Math.hypot(.0015,.38*lambdaNm*1e-6*Math.abs(B)/(hi-lo));
   pencils.push({lo,hi,y0,sigma,weight});
  }
 }
 return y=>{
  let value=0;
  for(const p of pencils) {
   let density;
   if(Math.abs(H)<1e-7) density=(p.hi-p.lo)*gaussian(y-p.y0,p.sigma);
   else {
    const a=p.y0+H*p.lo,b=p.y0+H*p.hi, scale=Math.SQRT2*p.sigma;
    density=(erf((y-Math.min(a,b))/scale)-erf((y-Math.max(a,b))/scale))/(2*Math.abs(H));
   }
   value+=p.weight*Math.max(0,density);
  }
  return .06*value/(2*C.pupilRadius);
 };
}

// Rays missing the whole lens mount propagate freely; rays hitting its rim
// are blocked. Intersections are clipped in slit-coordinate space, so moving
// the transverse withdrawal screw continuously vignettes the real field.
function bypassField(s,D,x,shift,lambdaNm) {
 const a=s*slope, r=s/D, k=1-r, half=C.slitWidth/2, D2=D*D;
 function intervals(y,h) {
  let lo=Math.max(-half,((h>0?0:-C.prismHalfWidth)-r*y)/k-h*a);
  let hi=Math.min(half,((h>0?C.prismHalfWidth:0)-r*y)/k-h*a);
  if(hi<=lo)return [];
  const out=[];
  for(const side of [-1,1]) {
   let l=lo,t=hi;
   for(const xp of [x-C.lensThickness/2,x+C.lensThickness/2]) {
    const z=xp/D, b=1-z;
    const edge=(shift+side*C.mountRadius-z*y)/b-h*a;
    if(side<0)t=Math.min(t,edge); else l=Math.max(l,edge);
   }
   if(t>l)out.push([l,t]);
  }
  return out;
 }
 return y=>{
  const plus=intervals(y,1), minus=intervals(y,-1);
  let p=0,cross=0;
  for(const [h,parts] of [[1,plus],[-1,minus]])for(const [lo,hi] of parts)
   p+=integrate(lo,hi,u=>D2/(D2+(y-u-h*a)**2));
  for(const p0 of plus)for(const p1 of minus) {
   cross+=integrate(Math.max(p0[0],p1[0]),Math.min(p0[1],p1[1]),u=>{
    const b=y-u,Lp=Math.hypot(D,b-a),Lm=Math.hypot(D,b+a);
    const opd=-4*a*b/(Lp+Lm)-2*slope*u;
    return D2/(Lp*Lm)*Math.cos(TAU*opd/(lambdaNm*1e-6));
   });
  }
  return Math.max(0,(p+2*cross)/(4*C.slitWidth));
 };
}

export function opticalField(s,D,x,shift,lambdaNm,power=true) {
 if(![s,D,x,shift,lambdaNm].every(Number.isFinite)||s<=0||x-C.lensThickness/2<=s||
    D<=x+C.lensThickness/2||shift<0||lambdaNm<=0||typeof power!=='boolean')
  throw Error('Invalid conjugate optical parameters');
 if(!power)return ()=>0;
 // In the parked detent every ray to the eyepiece misses the lens. Use the
 // unchanged finite-slit, coherent two-branch field of the released bench.
 if(shift===C.retractMax)return createField(s,D,lambdaNm,true);
 const image=imageField(s,D,x,shift,lambdaNm);
 const bypass=bypassField(s,D,x,shift,lambdaNm);
 return y=>{
  if(!Number.isFinite(y))throw Error('Invalid eyepiece coordinate');
  return image(y)+bypass(y);
 };
}

export function guideRays(s,D,x,shift) {
 const rays=[];
 if(shift===C.retractMax) {
  for(const h of [-1,1])for(const y of [-1,1]) {
   const q=(s/D)*y+(1-s/D)*h*s*slope;
   if(h*q>=0&&h*q<=G.prismHalfWidth)
    rays.push([[0,0,C.axisZ],[s,q,C.axisZ],[D,y,C.axisZ]]);
  }
 } else for(const h of [-1,1]) {
  const [lo,hi]=pupil(s,x,shift,0,h);
  if(hi>lo)for(const f of [.2,.8])rays.push(rayAtEye(s,D,x,shift,0,h,lo+f*(hi-lo)).points);
 }
 return rays;
}
