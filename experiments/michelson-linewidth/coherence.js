export const CENTER_NM=590;
export const WIDTH_RANGE_NM=[.018,.045];

// Width in nm between the two half-height spatial-frequency endpoints.
export function spectralWidth(centerNm,widthNm){
 const k0=1e6/centerNm;
 return (2*widthNm*k0*k0/1e6)/(1+Math.hypot(1,widthNm/centerNm));
}

export function wavelengthWidth(centerNm,widthPerMm){
 const k0=1e6/centerNm;
 return 1e6*widthPerMm/(k0*k0-widthPerMm*widthPerMm/4);
}

// Fourier transform of a unit-area line in cycles/mm, with its carrier
// removed. At zero path mismatch both spectra have unit coherence.
export function coherenceFunction(profile,bandwidth){
 if(profile==='gaussian'){
  const scale=(Math.PI*bandwidth)**2/(4*Math.LN2);
  return delay=>Math.exp(-scale*delay*delay);
 }
 if(profile==='lorentzian'){
  const scale=Math.PI*bandwidth;
  return delay=>Math.exp(-scale*Math.abs(delay));
 }
 throw Error('Invalid spectral profile');
}

// Differentiate the Gaussian phase with respect to angular wavenumber.
// Rayleigh length is proportional to wavenumber for a fixed source waist.
export function groupDelayTerms(z,zR,k,D,tiltU,tiltV){
 const denominator=z*z+zR*zR;
 return {
  origin:z+z*zR/(k*denominator)-2*D*(tiltU*tiltU+tiltV*tiltV),
  curvature:z*(z*z-zR*zR)/(2*denominator*denominator)
 };
}

export function sourceCoherence(s){
 return coherenceFunction(s.instrument.profile,spectralWidth(s.wavelengthNm,s.linewidthNm));
}
