import {rayTransfer, clamp} from './physics.js';
import {P} from './pupil-geometry.js';

// The actual stop is s mm BEFORE the objective principal plane.
// Stop -> free space s -> objective -> L -> positive eyepiece.
export function stopTransfer(fo, fe, L, s = P.stopOffset) {
  const t = rayTransfer(fo, fe, L);
  return {A:t.A, B:t.B + s*t.A, C:t.C, D:t.D + s*t.C};
}
export function screenTransfer(fo, fe, L, z, s = P.stopOffset) {
  const t = stopTransfer(fo, fe, L, s);
  return {...t, A:t.A + z*t.C, B:t.B + z*t.D};
}

// Exact overlap of two uniform disks. This is the irradiance produced by
// independent uniform stop positions and a uniform angular diffusion cone,
// not an artist's blur or an image scaled from the requested answer.
export function diskOverlap(a, b, r) {
  a = Math.abs(a); b = Math.abs(b); r = Math.abs(r);
  if (r >= a+b) return 0;
  if (r <= Math.abs(a-b)) return Math.PI * Math.min(a,b)**2;
  const u = clamp((r*r+a*a-b*b)/(2*r*a), -1, 1);
  const v = clamp((r*r+b*b-a*a)/(2*r*b), -1, 1);
  const q = Math.max(0, (-r+a+b)*(r+a-b)*(r-a+b)*(r+a+b));
  return a*a*Math.acos(u) + b*b*Math.acos(v) - .5*Math.sqrt(q);
}
export function diskShape(r, a, b) {
  const lo = Math.min(Math.abs(a),Math.abs(b));
  const hi = Math.max(Math.abs(a),Math.abs(b));
  if (lo < 1e-10) return Math.abs(r) < hi ? 1 : 0;
  return clamp(diskOverlap(a,b,r)/(Math.PI*lo*lo), 0, 1);
}
export function diskIrradiance(r, a, b, flux = 1) {
  const hi = Math.max(Math.abs(a),Math.abs(b));
  return hi > 0 ? flux*diskShape(r,a,b)/(Math.PI*hi*hi) : 0;
}

export function imageRadii(fo, fe, settings) {
  const {lengthMM:L, viewerMM:z, apertureMM, diffuser, screenMode} = settings;
  const t = stopTransfer(fo, fe, L);
  const theta = diffuser ? P.diffuseAngle : P.pointAngle;
  if (screenMode === 'screen') return {
    stop:Math.abs(t.A + z*t.C)*apertureMM/2,
    source:Math.abs(t.B + z*t.D)*theta
  };
  // Camera with its ground glass withdrawn, focused at infinity. No angular
  // ruler is supplied: this single point is used ONLY to collimate the tube.
  return {stop:Math.abs(P.focusRelay*t.C)*apertureMM/2,
    source:Math.abs(P.focusRelay*t.D)*theta};
}

// Public camera samples. Fixed spatial sampling, 8-bit camera auto-gain.
// The renderer AND reference see these same samples; no conjugate distance,
// pupil diameter, focal length, matrix coefficient or focus score is exposed.
export function observeImage(fo,fe,settings,camera={blurMM:0,dark:0}) {
 const halfMM=settings.screenMode==='screen'?P.pupilHalfMM:P.focusHalfMM,pitchMM=halfMM/800,radii=imageRadii(fo,fe,settings);
 const blur=settings.screenMode==='screen'?camera.blurMM:0,linear=[];
 const offsets=[];for(let j=0;j<8;j++)for(let k=0;k<12;k++){const a=2*Math.PI*(k+.5*(j%2))/12;const rho=blur*Math.sqrt((j+.5)/8);offsets.push([rho*Math.cos(a),rho*Math.sin(a)]);}
 for(let i=0;i<=1200;i++){let v=0;if(settings.power){
  if(blur>0)for(const [x,y] of offsets)v+=diskShape(Math.hypot(i*pitchMM-x,y),radii.stop,radii.source)/offsets.length;
  else for(const off of [-.375,-.125,.125,.375])v+=diskShape(Math.abs(i+off)*pitchMM,radii.stop,radii.source)/4;
 }linear.push(v);}
 // The camera's gain scales the WHOLE irradiance profile, with a fixed dark floor.
 const peak=Math.max(...linear,1e-12),levels=linear.map(v=>Math.round(255*(camera.dark+(1-camera.dark)*v/peak)));
 return {halfMM,pitchMM,levels};
}
export function radialLevel(image, r) {
  const x=Math.abs(r)/image.pitchMM, i=Math.floor(x);
  if (i>=image.levels.length-1) return 0;
  return (image.levels[i]*(1-x+i)+image.levels[i+1]*(x-i))/255;
}

// Same magnitude and tolerance contract as the released task.
export function acceptsMagnitude(M, fo, fe) {
  const actual=Math.abs(fo/fe);
  return Math.abs(M-actual)<=Math.max(.12,.04*actual);
}
