// Human arithmetic, not an instrument feature. Inputs are measured, zero-corrected
// native-channel peak centres and known FCC indices. No world/config/geometry access.
export function fitPeakCentres(anglesDeg, indices, wavelength = .15406) {
 if (anglesDeg.length < 2 || anglesDeg.length !== indices.length) throw Error('Need separated measured centres');
 const angles = anglesDeg.map(x => x * Math.PI / 180);
 let lattice = wavelength * Math.sqrt(indices[0]) / (2 * Math.sin(angles[0] / 2));
 let ratio = 0; // Numerical start only, identical for every measurement.
 for (let iteration = 0; iteration < 12; iteration++) {
  let aa = 0, aq = 0, qq = 0, ar = 0, qr = 0;
  for (let i = 0; i < angles.length; i++) {
   const s = wavelength * Math.sqrt(indices[i]) / (2 * lattice);
   if (!(s > 0 && s < 1 && Math.abs(ratio) < 1)) throw Error('No physical ray-circle fit');
   const beta = 2 * Math.asin(s), sb = Math.sin(beta), cb = Math.cos(beta);
   const den = Math.sqrt(1 - (ratio * sb) ** 2);
   const predicted = beta - Math.asin(ratio * sb);
   const ja = -2 * s / (lattice * Math.sqrt(1 - s * s)) * (1 - ratio * cb / den);
   const jq = -sb / den, residual = angles[i] - predicted;
   aa += ja * ja; aq += ja * jq; qq += jq * jq;
   ar += ja * residual; qr += jq * residual;
  }
  const determinant = aa * qq - aq * aq;
  if (!(determinant > 1e-12)) throw Error('Peak-centre fit is singular');
  const da = (ar * qq - qr * aq) / determinant;
  const dq = (qr * aa - ar * aq) / determinant;
  lattice += da; ratio += dq;
  if (Math.abs(da) < 1e-12 && Math.abs(dq) < 1e-12) break;
 }
 const residualsDeg = [], individualLatticeNm = [];
 angles.forEach((alpha, i) => {
  const beta = 2 * Math.asin(wavelength * Math.sqrt(indices[i]) / (2 * lattice));
  residualsDeg.push((alpha - beta + Math.asin(ratio * Math.sin(beta))) * 180 / Math.PI);
  const ray = Math.atan2(Math.sin(alpha), Math.cos(alpha) - ratio);
  individualLatticeNm.push(wavelength * Math.sqrt(indices[i]) / (2 * Math.sin(ray / 2)));
 });
 return {lattice, ratio, residualsDeg, individualLatticeNm};
}
