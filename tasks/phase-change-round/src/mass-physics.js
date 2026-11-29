import {BALANCE} from './mass-geometry.js';
export const STANDARD_MASS=.05; // kg, marked 50.00 g on the insulated capsule.
export const CELL_TARE={round:.0375,hex:.042}; // Independently calibrated empty assemblies, kg.
export const PAN_MASS_G=12,TRIM_MASS_G=12,TRIM_ARM_MM=99.9;
export const COARSE_POISE_G=100,FINE_POISE_G=1;
export const PAN_COMPLIANCE=.01; // mm per nominal gram of residual load.
export const COARSE_CG_Z=9,FINE_CG_Z=5; // Rider centres above their local tracks, mm.

export function comparatorMechanics(balance,loadKg){
  const b=BALANCE;
  const loadMoment=(1000*loadKg+PAN_MASS_G)*b.loadArm;
  const poiseMoment=COARSE_POISE_G*balance.coarse+FINE_POISE_G*(100*balance.fine);
  const trimMoment=TRIM_MASS_G*TRIM_ARM_MM;
  const residual=(loadMoment-poiseMoment-trimMoment)/b.nominalArm;
  const zMoment=(COARSE_POISE_G*COARSE_CG_Z+FINE_POISE_G*FINE_CG_Z)/b.nominalArm;
  // Include the small CG-height contribution while the compound tracks tilt.
  // At a null the angle is zero and the exact ordinary moment ratio remains.
  let offset=-PAN_COMPLIANCE*residual;
  for(let i=0;i<8;i++)offset=-PAN_COMPLIANCE*(residual-zMoment*Math.tan(Math.asin(offset/b.loadArm)));
  return {residual,offset,torque:residual/1000*9.80665*b.nominalArm/1000};
}
export function comparatorReading(balance){
  const div=-balance.offset/PAN_COMPLIANCE/.05;
  return {
    coarse:balance.coarse,fine:balance.fine,
    division:Number(Math.max(-5,Math.min(5,div)).toFixed(1)),
    overrange:Math.abs(div)>5,contact:!!balance.contact,
  };
}
export function turnComparator(balance,id,turns){
  if(id==='massCoarse')balance.coarse=Math.max(0,Math.min(100,Math.round(balance.coarse+10*turns)));
  if(id==='massFine')balance.fine=Math.max(0,Math.min(1,Math.round(100*(balance.fine+.1*turns))/100));
}
