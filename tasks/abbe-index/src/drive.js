import {G} from './geometry.js';
const rad=x=>x*Math.PI/180,deg=x=>x*180/Math.PI;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const SCREW_MIN_MM=G.tangentOffsetMm*Math.tan(rad(G.thetaMin-G.tangentDatumDeg));
export const SCREW_MAX_MM=G.tangentOffsetMm*Math.tan(rad(G.thetaMax-G.tangentDatumDeg));
export const OUTPUT_TURNS_MAX=(SCREW_MAX_MM-SCREW_MIN_MM)/G.tangentPitchMm;
export const DRIVE_HALF_TURNS=G.driveHoldingTorqueNm/(2*Math.PI*G.driveStiffnessNmPerRad);
export const DRIVE_INPUT_MIN=-DRIVE_HALF_TURNS;
export const DRIVE_INPUT_MAX=OUTPUT_TURNS_MAX+DRIVE_HALF_TURNS;

export function screwPositionMm(theta) {
 return G.tangentOffsetMm*Math.tan(rad(theta-G.tangentDatumDeg));
}
export function outputToDriveTurns(theta) {
 return (screwPositionMm(theta)-SCREW_MIN_MM)/G.tangentPitchMm;
}
export function driveTurnsToOutput(turns) {
 if(turns<=0)return G.thetaMin;
 if(turns>=OUTPUT_TURNS_MAX)return G.thetaMax;
 return G.tangentDatumDeg+deg(Math.atan((SCREW_MIN_MM+G.tangentPitchMm*turns)/G.tangentOffsetMm));
}
// q is actual input revolutions; the spring/Coulomb projection acts on the
// driven SCREW revolutions, not on output optical degrees. The slotted lever
// and fixed guide then determine theta by the tangent constraint.
export function advanceAngleDrive(q,theta,turns) {
 const effective=clamp(turns,DRIVE_INPUT_MIN-q,DRIVE_INPUT_MAX-q);
 const input=clamp(q+effective,DRIVE_INPUT_MIN,DRIVE_INPUT_MAX);
 const previous=outputToDriveTurns(theta);
 const driven=clamp(clamp(previous,input-DRIVE_HALF_TURNS,
  input+DRIVE_HALF_TURNS),0,OUTPUT_TURNS_MAX);
 return {input,output:driven===previous?theta:driveTurnsToOutput(driven),effectiveTurns:effective};
}
export function driveTwistRad(input,theta) {
 return 2*Math.PI*(input-outputToDriveTurns(theta));
}
export function driveTorqueNm(input,theta) {
 return G.driveStiffnessNmPerRad*driveTwistRad(input,theta);
}
