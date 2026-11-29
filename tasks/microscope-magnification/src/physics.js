import {G} from './geometry.js';
import {windowPinhole} from './window-optics.js';
export const rad=d=>d*Math.PI/180;
export const deg=r=>r*180/Math.PI;
export const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));

// Original microscope, unchanged: objective -> L -> eyepiece.
export function lensMatrix(fo,fe) {
 const L=G.tubeLengthMM;
 return {A:1-L/fo,B:L,C:(L-fo-fe)/(fo*fe),D:1-L/fe};
}
export function focusDistanceMM(matrix) {return -matrix.D/matrix.C;}
export function absoluteMagnification(matrix) {
 return Math.abs(matrix.D)*G.referenceMM/focusDistanceMM(matrix);
}
export function apparentDirectionRad(matrix,s,h,pupilHeight=0) {
 return matrix.D*h/s-(matrix.C+matrix.D/s)*pupilHeight;
}

// A circular entrance pupil has variance R^2/4 on either transverse axis.
// The Gaussian equivalent is the same moment-matched PSF as the baseline.
// Both the grating centres and its finite line segments rotate physically.
export function markReadings(matrix,distanceMM,panMM,power,azimuthDeg=0,tiltDeg=0) {
 const a=rad(azimuthDeg),c=Math.cos(a),s=Math.sin(a);
 const g=rad(tiltDeg),cg=Math.cos(g),sg=Math.sin(g),marks=[];
 for(let id=G.sampleFirstId;id<=G.sampleLastId;id++) {
  const u=id*G.samplePitchMM,objectDistance=distanceMM-u*sg;
  const gain=matrix.D/objectDistance,defocus=matrix.C+gain;
  const pupilSigma=Math.abs(deg(defocus))*G.entrancePupilRadiusMM/2;
  const psf2=G.relaySigmaDeg**2+pupilSigma**2;
  // Differentiate the actual projective map along the finite line width.
  // Keep its normal/longitudinal covariance, including off-axis X travel.
  const normalWidth=deg(matrix.D*(distanceMM*cg+panMM*sg*c)/objectDistance**2*G.sampleLineWidthMM);
  const alongWidth=deg(matrix.D*panMM*sg*s/objectDistance**2*G.sampleLineWidthMM);
  const variance=psf2+normalWidth**2/12,cov=normalWidth*alongWidth/12;
  const sigma=Math.sqrt(variance),shear=cov/variance;
  const conditional=Math.sqrt(psf2+alongWidth**2/12-cov*cov/variance);
  const peak=Math.min(1,Math.abs(normalWidth)/(Math.sqrt(2*Math.PI)*sigma));
  marks.push({id,
   angleDeg:deg(apparentDirectionRad(matrix,objectDistance,panMM+u*cg*c)),
   angleYDeg:deg(apparentDirectionRad(matrix,objectDistance,u*cg*s)),
   lineTiltDeg:azimuthDeg,sigmaDeg:sigma,psfSigmaDeg:conditional,psfShear:shear,
   lengthDeg:Math.abs(deg(gain*(id%5===0?G.sampleMajorLengthMM:G.sampleMinorLengthMM))),
   intensity:power?peak:0,
  });
 }
 return marks;
}

// The incident beam makes alpha with the pivot axis (Y), rather than being
// perpendicular to it. Reflect the actual 3-D ray, then project onto the
// receiver tangent plane. The microscope's own ray matrix is untouched.
export function comparatorCoordinates(h,axisAngleDeg=G.comparatorBeamAxisDeg) {
 const theta=Math.asin(h/G.comparatorArmMM),a=rad(axisAngleDeg);
 const sa=Math.sin(a),ca=Math.cos(a),t0=2*rad(G.comparatorDatumDeg);
 const ray=[sa*Math.cos(2*theta),ca,sa*Math.sin(2*theta)];
 const axis=[sa*Math.cos(t0),ca,sa*Math.sin(t0)];
 const ex=[-Math.sin(t0),0,Math.cos(t0)];
 const ey=[ca*Math.cos(t0),-sa,ca*Math.sin(t0)];
 const dot=(u,v)=>u.reduce((q,x,i)=>q+x*v[i],0),den=dot(ray,axis);
 return {x:dot(ray,ex)/den,y:dot(ray,ey)/den,ray,axis,ex,ey};
}
export function fiducialReading(h,power) {
 return windowPinhole(comparatorCoordinates(h),G.fiducialRadiusDeg,G.relaySigmaDeg,power);
}

// Clamp before multiplication, so finite attempted overtravel cannot overflow.
export function drivenPosition(value,turns,lead,lo,hi) {
 const accepted=clamp(turns,(lo-value)/lead,(hi-value)/lead);
 return clamp(value+accepted*lead,lo,hi);
}

// Mechanical play operator. The screw drives either side of the follower's
// clearance; encoder and fiducial follow the actual output, not the demand.
export function driveWithPlay(input,output,turns,lead,lo,hi,gap) {
 const q=drivenPosition(input,turns,lead,lo-gap/2,hi+gap/2);
 const h=clamp(clamp(output,q-gap/2,q+gap/2),lo,hi);
 return {input:q,output:h};
}
