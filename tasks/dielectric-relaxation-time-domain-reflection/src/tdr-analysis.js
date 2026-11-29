// Public numerical data reduction. Inputs are screen readings and certified
// constants; this module has no world, seed, state or specimen access.
import {TDR} from './tdr-geometry.js';
import {crestDeficit,nominalVacuumF} from './tdr-physics.js';
import {finiteRodVacuumF} from './tdr-field.js';

export function losslessCapacitance(widthUs,deficitUv) {
 const target=deficitUv*1e-6;
 if(!(target>0&&target<2*TDR.incidentV)) throw Error('Invalid calibration crest');
 let lo=1e-16,hi=1e-7;
 for(let i=0;i<65;i++) {
  const mid=(lo+hi)/2;
  if(crestDeficit(widthUs,mid)>target) hi=mid;else lo=mid;
 }
 return (lo+hi)/2;
}
export function calibrateProbe(air,oil) {
 const ca=losslessCapacitance(air.widthUs,air.deficitUv);
 const co=losslessCapacitance(oil.widthUs,oil.deficitUv);
 const vacuumF=(co-ca)/(TDR.referenceEps-1),strayF=ca-vacuumF;
 if(!(vacuumF>0&&strayF>0)) throw Error('Inconsistent AIR / reference calibration');
 return {vacuumF,strayF,airPf:ca*1e12,oilPf:co*1e12,
  vacuumPf:vacuumF*1e12,strayPf:strayF*1e12,fieldModelPf:finiteRodVacuumF()*1e12,
  longRodModelPf:nominalVacuumF()*1e12,endCorrectionScale:vacuumF/nominalVacuumF(),
  calibrationToFiniteModel:vacuumF/finiteRodVacuumF()};
}
export function invertPulsePair(first,second,calibration) {
 if(!(second.widthUs>first.widthUs&&first.deficitUv>0&&second.deficitUv>0)) throw Error('Need two different positive pulse widths');
 const ciF=calibration.strayF+TDR.backgroundEps*calibration.vacuumF;
 const y1=first.deficitUv*1e-6,y2=second.deficitUv*1e-6;
 if(y1<=crestDeficit(first.widthUs,ciF)) throw Error('No resolved excess polarization');
 function strength(tauUs) {
  let lo=0,hi=1e-10;
  // Bracket the nuisance strength from this measured amplitude, rather than
  // imposing a seed-dependent capacitance interval on a trial time constant.
  while(crestDeficit(first.widthUs,ciF,hi,tauUs*1e-6)<y1) {
   hi*=2;if(hi>1e-2) throw Error('Unresolved polarization amplitude');
  }
  for(let i=0;i<60;i++) {
   const cd=(lo+hi)/2;
   if(crestDeficit(first.widthUs,ciF,cd,tauUs*1e-6)>y1) hi=cd;else lo=cd;
  }
  return (lo+hi)/2;
 }
 const residual=tauUs=>crestDeficit(second.widthUs,ciF,strength(tauUs),tauUs*1e-6)-y2;
 // Broad, declared instrument analysis interval, not the seeded truth range.
 let lo=.2,hi=2000;
 if(residual(lo)*residual(hi)>=0) throw Error('Pulse pair does not bracket a resolvable single relaxation');
 for(let i=0;i<62;i++) {
  const mid=(lo+hi)/2;
  if(residual(mid)>0) hi=mid;else lo=mid;
 }
 const tauUs=(lo+hi)/2,cdF=strength(tauUs);
 const prediction=[first,second].map(r=>crestDeficit(r.widthUs,ciF,cdF,tauUs*1e-6)*1e6);
 return {tauUs,deltaPf:cdF*1e12,deltaEps:cdF/calibration.vacuumF,
  ciPf:ciF*1e12,predictedDeficitUv:prediction,
  residualUv:Math.max(Math.abs(prediction[0]-first.deficitUv),Math.abs(prediction[1]-second.deficitUv))};
}
// Independent slow-pulse approximation for a useful check, NOT the submitted
// exact two-pole fit. D*T/(2 Z0 A) - C_inf = C_D(1-exp(-T/tau)).
export function slowPulseCheck(first,second,ciPf) {
 const k=2*TDR.z0Ohm*TDR.incidentV;
 const a=first.widthUs*first.deficitUv/k-ciPf;
 const b=second.widthUs*second.deficitUv/k-ciPf;
 const ratio=b/a;
 if(!(ratio>1&&ratio<second.widthUs/first.widthUs)) throw Error('Ill-conditioned pulse pair');
 let lo=.2,hi=2000;
 for(let i=0;i<65;i++) {
  const tau=(lo+hi)/2;
  const trial=Math.expm1(-second.widthUs/tau)/Math.expm1(-first.widthUs/tau);
  if(trial>ratio) hi=tau;else lo=tau;
 }
 return {ratio,tauUs:(lo+hi)/2};
}
