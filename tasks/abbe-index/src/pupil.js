import {G} from './geometry.js';

// Deposited intensity coating, physically clipped by the 37-mm clear radius.
export function pupilTransmission(xMm,yMm) {
 if(Math.hypot(xMm,yMm)>37)return 0;
 const s2=G.pupilSigmaMm**2,d=G.pupilOffsetMm;
 return Math.min(1,Math.exp(-((xMm-d)**2+yMm*yMm)/(2*s2))+
  Math.exp(-((xMm+d)**2+yMm*yMm)/(2*s2)));
}
export const pupilLobeWeight=G.pupilSigmaMm**2/G.pupilReferenceSigmaMm**2;

// Fixed physical screen coordinate divided by the 60-mm calibration datum.
// The internal beta variable is NOT a direct incident angle away from s=60.
export function reticleSlope(nominalDeg) {
 return Math.tan(G.fieldHalfDeg*Math.PI/180)*nominalDeg/G.fieldHalfDeg;
}
export function relayTransfer(focus) {
 const f0=G.relayFocalLengthMm,dz=G.focusTravelMm*focus;
 const s=G.imagePlaneZMm-(G.objectiveDatumZMm+dz);
 return {dz,s,magnification:s/f0,
  pupilSlopeCoefficient:(1-s/G.objectiveFocalXmm)/f0,
  pupilSlopeCoefficientY:(1-s/G.objectiveFocalYmm)/f0};
}
export function inputSlopes(betaX,betaY,pMm,qMm,focus) {
 const {magnification:M,pupilSlopeCoefficient:kx,pupilSlopeCoefficientY:ky}=relayTransfer(focus);
 return {u:(reticleSlope(betaX)-kx*pMm)/M,
         v:(reticleSlope(betaY)-ky*qMm)/M};
}
export function pupilShiftDeg(focus) {
 return 180/Math.PI*G.pupilOffsetMm*relayTransfer(focus).pupilSlopeCoefficient;
}
export function inputSigmaSlopes(focus) {
 const {magnification:M,pupilSlopeCoefficient:kx,pupilSlopeCoefficientY:ky}=relayTransfer(focus);
 const screen=G.focusedSigmaDeg*Math.PI/180;
 return {x:Math.hypot(screen,kx*G.pupilSigmaMm)/M,
         y:Math.hypot(screen,ky*G.pupilSigmaMm)/M};
}
// Kept for diagnostics of the X meridian; spatial physics uses BOTH variances.
export function inputSigmaSlope(focus) {return inputSigmaSlopes(focus).x;}
export function screenFluxFactor(u,v,focus) {
 const M=relayTransfer(focus).magnification;
 return 1/(M*M*(1+u*u+v*v)**2);
}
