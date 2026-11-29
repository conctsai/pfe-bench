// Rutherford thin-foil model. Energy: MeV; lengths: mm; cross sections: barn/sr.
export const COULOMB_MEV_FM = 1.43996448;
export const AVOGADRO = 6.02214076e23;
export const BARN_M2 = 1e-28;
export const rad = degrees => degrees * Math.PI / 180;
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const quantize = (x, step) => Math.round(x / step) * step;

export function rutherfordBarn(energyMeV, targetZ, thetaDeg) {
 if (!(energyMeV > 0 && targetZ > 0 && thetaDeg > 0 && thetaDeg < 180))
  throw Error('Invalid Rutherford parameters');
 // Alpha charge z=2; 100 fm² = 1 barn. Heavy stationary nucleus approximation.
 const lengthFm = 2 * targetZ * COULOMB_MEV_FM / (4 * energyMeV);
 return lengthFm ** 2 / (100 * Math.sin(rad(thetaDeg / 2)) ** 4);
}

export function solidAngleSr(apertureRadiusMm, distanceMm) {
 if (!(apertureRadiusMm > 0 && distanceMm > apertureRadiusMm))
  throw Error('Invalid aperture geometry');
 // Exact solid angle of a circular aperture normal to the target-detector axis.
 const q = (apertureRadiusMm / distanceMm) ** 2;
 return 2 * Math.PI * q / (Math.sqrt(1 + q) * (Math.sqrt(1 + q) + 1));
}

export function arealAtomsM2(massUgCm2, atomicMassGmol) {
 if (!(massUgCm2 > 0 && atomicMassGmol > 0)) throw Error('Invalid foil');
 return massUgCm2 * .01 * AVOGADRO / atomicMassGmol;
}

export function scatteringRate(fluxPerS, atomsM2, omegaSr, crossSectionBarn) {
 return fluxPerS * atomsM2 * omegaSr * crossSectionBarn * BARN_M2;
}

export function measuredCrossSection(counts, seconds, backgroundPerS, fluxPerS, atomsM2, omegaSr) {
 if (!(seconds > 0 && fluxPerS > 0 && atomsM2 > 0 && omegaSr > 0))
  throw Error('Invalid normalization');
 return (counts / seconds - backgroundPerS) / (fluxPerS * atomsM2 * omegaSr * BARN_M2);
}

// A seeded stream is used only by the physical pulse source, never by the reference.
export function randomStream(seed) {
 let s = seed >>> 0;
 return () => {
  s = (s + 0x6d2b79f5) >>> 0;
  let x = s;
  x = Math.imul(x ^ (x >>> 15), x | 1);
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return (((x ^ (x >>> 14)) >>> 0) + .5) / 4294967296;
 };
}
export const exponentialInterval = (ratePerS, random) => ratePerS > 0 ? -Math.log(random()) / ratePerS : Infinity;

// Solid-angle quadrature over the actual circular aperture plane. This accepts
// a physical angular differential cross section; counts use the integrated
// response, not the central value multiplied by an ideal small aperture.
export function apertureQuadrature(thetaDeg,a,R,nr=8,nphi=16){
 const angle=rad(thetaDeg),cos=[],weight=[];
 for(let i=0;i<nr;i++)for(let j=0;j<nphi;j++){
  const r=a*(i+.5)/nr,phi=2*Math.PI*(j+.5)/nphi,d=Math.sqrt(R*R+r*r);
  cos.push((R*Math.cos(angle)+r*Math.cos(phi)*Math.sin(angle))/d);
  weight.push(R*r*(a/nr)*(2*Math.PI/nphi)/(d*d*d));
 }
 return {cos,weight};
}
export function acceptedCrossSection(theta,a,R,angular,nr=8,nphi=16){
 const q=apertureQuadrature(theta,a,R,nr,nphi);
 return q.cos.reduce((s,c,i)=>s+q.weight[i]*angular(Math.acos(clamp(c,-1,1))*180/Math.PI),0);
}
