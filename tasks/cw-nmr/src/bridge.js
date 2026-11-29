import {ATTACHMENT, STATIC_SITE, attachmentKernel, cellQuadrature} from './local-field.js';

export const BRIDGE = Object.freeze({
 cellSpacingMM: 50, stageMinMM: -50, stageMaxMM: 0,
 coilRadiusMM: 6.75, coilHalfLengthMM: 16,
 coilZMM: Object.freeze(Array.from({length:11},(_,j)=>-16+3*j)),
 referenceOffsetMM: Object.freeze([1.5,.8,50]),
 phasePitchDeg: 90, calibrationMV: 10,
 detectorPhaseDeg: 17, cableDelayNS: 8,
 noisePeakMV: .018, phaseDigits: 1, stageDigits: 1,
 guideXMM: Object.freeze([-6,6]), guideYMM: -90,
 guideRadiusMM: 2, sleeveInnerMM: 2.1, sleeveOuterMM: 3, sleeveHeightMM: 6,
 carriageZMM: -42, lowStopZMM: -96, highStopZMM: -38,
 referenceHalfEdgeMM:.02, referenceMagnetMM:Object.freeze([1.5,3.7,50]),
 referenceMagnetRadiusMM:1.9, referenceCaseRadiusMM:2, referenceBrT:1.30,
 upperCollarInnerMM:6.2,
});

// Sum the on-axis Biot-Savart fields of the eleven actually drawn turns.
export function coilEnvelope(z) {
 const r = BRIDGE.coilRadiusMM;
 const sum = p => BRIDGE.coilZMM.reduce((s,q)=>s+r*r/(r*r+(p-q)**2)**1.5,0);
 return sum(z)/sum(0);
}

export function rfCoilVector(point, segments=128) {
 const r=BRIDGE.coilRadiusMM, field=[0,0,0], da=2*Math.PI/segments;
 for(const z of BRIDGE.coilZMM) for(let j=0;j<segments;j++) {
  const a=(j+.5)*da, c=Math.cos(a), s=Math.sin(a);
  const R=[point[0]-r*c,point[1]-r*s,point[2]-z];
  const dl=[-r*s*da,r*c*da,0], k=1/Math.hypot(...R)**3;
  field[0]+=dl[1]*R[2]*k;
  field[1]-=dl[0]*R[2]*k;
  field[2]+=(dl[0]*R[1]-dl[1]*R[0])*k;
 }
 const center=BRIDGE.coilZMM.reduce((sum,z)=>sum+2*Math.PI*r*r/(r*r+z*z)**1.5,0);
 return field.map(v=>v/center);
}

// A source-free quadrupole term in the surveyed pole gap: div B = curl B = 0.
// The inclined pole shims supply this term, independently of sphere moment.
export const shimVector=(point,gradient)=>[gradient*point[2],0,gradient*point[0]];
export const shimGradientFor=seed=>.0018+.00016*(seed%5);

export function referenceMagnetVector(point,positionMM,imagePairs=48) {
 const source=BRIDGE.referenceMagnetMM;
 const moment=BRIDGE.referenceBrT*(BRIDGE.referenceMagnetRadiusMM*.001)**3/(3e-7);
 const field=[0,0,0];
 for(let n=-imagePairs;n<=imagePairs;n++) {
  const sign=n%2===0?1:-1;
  const r=[point[0]-n*STATIC_SITE.gap-sign*source[0],
   point[1]-source[1],point[2]-source[2]-positionMM].map(v=>v*.001);
  const r2=r.reduce((s,v)=>s+v*v,0),c=1e-7*moment*sign/r2**1.5;
  r.forEach((v,i)=>{field[i]+=c*(3*r[1]*v/r2-Number(i===1));});
 }
 return field;
}

export function stageCells(residual, positionMM, gradient=0) {
 const moment = residual / attachmentKernel([0, 0, 0], STATIC_SITE)[0];
 return [[0,0,0],BRIDGE.referenceOffsetMM].map((offset,index) =>
  cellQuadrature().map(({point, weight}) => {
   const p = point.map((v,i)=>v*(index?BRIDGE.referenceHalfEdgeMM/ATTACHMENT.cellHalfEdge:1)+offset[i]+(i===2?positionMM:0));
   const shim=shimVector(p,gradient);
   const magnet=referenceMagnetVector(p,positionMM);
   return {weight, vector: attachmentKernel(p, STATIC_SITE).map((v,i)=>v*moment+shim[i]+magnet[i]),
    rfVector:rfCoilVector(p)};
  }));
}

export function detectorAngle(frequencyMHz, tuneMHz, phaseDeg) {
 const tank = Math.atan(76 * (frequencyMHz - tuneMHz) / tuneMHz);
 return (BRIDGE.detectorPhaseDeg - phaseDeg) * Math.PI / 180 +
  2 * Math.PI * frequencyMHz * BRIDGE.cableDelayNS * .001 + tank;
}

export function bridgeZero(frequencyMHz) {
 const x = frequencyMHz - 15;
 return 2.4 + .43 * x + .027 * x * x;
}

// Time advances bounded band-limited voltage noise, not observation count.
// ZERO/CAL use the same receiver and expose its zero and noise directly.
export function bridgeNoise(time, seed) {
 return BRIDGE.noisePeakMV * (
  .55 * Math.sin(2 * Math.PI * 37.3 * time + seed * .71) +
  .30 * Math.sin(2 * Math.PI * 61.7 * time + seed * 1.13) +
  .15 * Math.sin(2 * Math.PI * 113.9 * time + seed * .37));
}

export function stageClearances(positionMM) {
 const carriageZ = STATIC_SITE.center[2] + BRIDGE.carriageZMM + positionMM;
 return {
  capillaryToSphereMM: 4.2 - ATTACHMENT.caseRadius - ATTACHMENT.tubeOuter,
  capillaryToRFMM: STATIC_SITE.rfInner - ATTACHMENT.tubeOuter,
  referenceToRFMM: STATIC_SITE.rfInner-Math.hypot(...BRIDGE.referenceOffsetMM.slice(0,2))-ATTACHMENT.tubeOuter,
  referenceToCollarMM: STATIC_SITE.collarInner-Math.hypot(...BRIDGE.referenceOffsetMM.slice(0,2))-ATTACHMENT.tubeOuter,
  tubeToTubeMM: Math.hypot(...BRIDGE.referenceOffsetMM.slice(0,2))-2*ATTACHMENT.tubeOuter,
  referenceToSphereMM: Math.hypot(BRIDGE.referenceOffsetMM[0],BRIDGE.referenceOffsetMM[1]-ATTACHMENT.offset[1])-ATTACHMENT.caseRadius-ATTACHMENT.tubeOuter,
  capillaryToShimMM: 15-ATTACHMENT.tubeOuter,
  referenceToShimMM: 15-BRIDGE.referenceOffsetMM[0]-ATTACHMENT.tubeOuter,
  capToCapMM: Math.hypot(...BRIDGE.referenceOffsetMM.slice(0,2))-1.5,
  standardTagToGuideMM: 15.5,
  standardTagToBenchMM: 124 + positionMM - 6 - 10,
  carriageToLowerYokeMM: carriageZ - 1.5 - 60,
  capillaryToUpperYokeMM: 260 - (232 + positionMM),
  sphereStemToRFMM: Math.min(...BRIDGE.coilZMM.map(Math.abs)) - .5 - ATTACHMENT.stemRadius,
  sphereStemToMovingStemMM: 175 - ATTACHMENT.stemRadius - (169.5 + positionMM),
  guideBoreMM: BRIDGE.sleeveInnerMM - BRIDGE.guideRadiusMM,
  guideToArmMM: 3 - BRIDGE.guideRadiusMM,
  guideToRulerMM: 400 - 46 / 2 - (365 + 6 + BRIDGE.sleeveOuterMM),
  handleToHousingMM: 365 - 6 - (330 + 56 / 2),
  upperStopMM: BRIDGE.highStopZMM - 1 - BRIDGE.carriageZMM - positionMM - BRIDGE.sleeveHeightMM / 2,
  lowerStopMM: BRIDGE.carriageZMM + positionMM - BRIDGE.sleeveHeightMM / 2 - BRIDGE.lowStopZMM - 1,
  movingMagnetToRFMM:STATIC_SITE.rfInner-Math.hypot(...BRIDGE.referenceMagnetMM.slice(0,2))-BRIDGE.referenceCaseRadiusMM,
  movingMagnetToCollarMM:BRIDGE.upperCollarInnerMM-Math.hypot(...BRIDGE.referenceMagnetMM.slice(0,2))-BRIDGE.referenceCaseRadiusMM,
  crosspieceToCollarMM:BRIDGE.upperCollarInnerMM-Math.hypot(2.25,5),
  movingMagnetToReferenceMM:Math.hypot(...BRIDGE.referenceMagnetMM.slice(0,2).map((v,i)=>v-BRIDGE.referenceOffsetMM[i]))-BRIDGE.referenceCaseRadiusMM-ATTACHMENT.tubeOuter,
  movingMagnetToTubeMM:Math.hypot(...BRIDGE.referenceMagnetMM.slice(0,2))-BRIDGE.referenceCaseRadiusMM-ATTACHMENT.tubeOuter,
  movingMagnetToYokeMM:260-(175+BRIDGE.referenceMagnetMM[2]+positionMM+BRIDGE.referenceCaseRadiusMM),
  movingMagnetToFixedSphereMM:Math.hypot(BRIDGE.referenceMagnetMM[0],BRIDGE.referenceMagnetMM[1]-ATTACHMENT.offset[1],50+positionMM)-BRIDGE.referenceCaseRadiusMM-ATTACHMENT.caseRadius,
 };
}
