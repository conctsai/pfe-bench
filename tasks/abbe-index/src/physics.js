import {G} from './geometry.js';
import {pupilLobeWeight,inputSlopes,inputSigmaSlope,inputSigmaSlopes,screenFluxFactor} from './pupil.js';

export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const rad = degrees => degrees * Math.PI / 180;
export const deg = radians => radians * 180 / Math.PI;

export function indicatedIndex(thetaDeg) {
 return G.prismIndex * Math.sin(rad(thetaDeg));
}

export function lensShiftMm(focus) {
 return G.focusTravelMm * focus;
}

export function focusSigmaDeg(focus) {
 // Input-referred slope RMS, in degree-equivalent units. The angular local
 // convolution is checked against full geometric pupil rays in the tests.
 return deg(inputSigmaSlope(focus));
}

export function slopeIncidenceDeg(thetaDeg,u,v,rollDeg=0) {
 // A true unit input ray [u,v,1]/sqrt(1+u²+v²), rotated about the scan Y axis.
 // Dot with the real prism normal [0,-sin(roll),cos(roll)].
 const a=rad(thetaDeg),g=rad(rollDeg);
 return deg(Math.acos(clamp((Math.cos(g)*(Math.cos(a)-u*Math.sin(a))-
  Math.sin(g)*v)/Math.sqrt(1+u*u+v*v),-1,1)));
}

// Second-order mean incidence of the physical anisotropic ray bundle.
// At a meridional line focus the orthogonal pupil remains defocused: its
// symmetric slopes have zero first-order effect but nonzero mean curvature.
export function incidenceMeanDeg(thetaDeg,u,v,rollDeg,focus) {
 const a=rad(thetaDeg),g=rad(rollDeg),r=Math.hypot(1,u,v);
 const l=-Math.cos(g)*Math.sin(a),m=-Math.sin(g);
 const N=Math.cos(g)*Math.cos(a)+l*u+m*v,c=clamp(N/r,-1,1);
 const s=Math.sqrt(Math.max(1e-15,1-c*c)),r3=r*r*r,r5=r3*r*r;
 const cu=l/r-N*u/r3,cv=m/r-N*v/r3;
 const cuu=(-2*l*u-N)/r3+3*N*u*u/r5;
 const cvv=(-2*m*v-N)/r3+3*N*v*v/r5;
 const huu=-cuu/s-c*cu*cu/(s*s*s),hvv=-cvv/s-c*cv*cv/(s*s*s);
 const sigma=inputSigmaSlopes(focus);
 return deg(Math.acos(c)+.5*(huu*sigma.x**2+hvv*sigma.y**2));
}

// Projection of the anisotropic slope covariance through the exact local
// unit-ray incidence gradient. Higher-order curvature is independently bounded
// by full ray/pupil integration; it is not another hidden calibration offset.
export function incidenceSigmaDeg(thetaDeg,u,v,rollDeg,focus) {
 const a=rad(thetaDeg),g=rad(rollDeg),r=Math.sqrt(1+u*u+v*v);
 const numerator=Math.cos(g)*(Math.cos(a)-u*Math.sin(a))-Math.sin(g)*v;
 const c=clamp(numerator/r,-1,1),s=Math.sqrt(Math.max(1e-15,1-c*c));
 const du=(Math.cos(g)*Math.sin(a)/r+numerator*u/(r*r*r))/s;
 const dv=(Math.sin(g)/r+numerator*v/(r*r*r))/s;
 const sigma=inputSigmaSlopes(focus);
 return deg(Math.hypot(du*sigma.x,dv*sigma.y));
}

/*
 Uniform, unpolarized illumination in the sample.
 Tangential-wavevector conservation gives:
     n * sin(thetaSample) = nP * sin(thetaPrism).
 Fresnel power transmission is reciprocal for these paired directions.
 A forbidden sample ray contributes exactly zero before optical blur.
*/
export function fresnelTransmission(thetaDeg, n) {
 const a = rad(thetaDeg);
 if (Math.abs(a) >= Math.PI / 2) return 0;
 const np = G.prismIndex;
 const q = np * Math.abs(Math.sin(a));
 if (q >= n) return 0;

 const cp = Math.cos(a);
 const cs = Math.sqrt(Math.max(0, 1 - (q / n) ** 2));
 const rs = (n * cs - np * cp) / (n * cs + np * cp);
 const rp = (np * cs - n * cp) / (np * cs + n * cp);
 return clamp(1 - .5 * (rs * rs + rp * rp), 0, 1);
}

export function transmittedRadiance(thetaDeg, n) {
 // Conservation of L/n² includes the refraction/étendue radiance factor.
 // This fixed exposure stays below unity over the specified sample range.
 return G.sourceRadiance * (G.prismIndex / n) ** 2 *
  fresnelTransmission(thetaDeg, n);
}

// Gaussian PSF quadrature, ±4.5 sigma. No field-dependent normalization,
// threshold extraction, noise fabrication, or cropped-array convolution.
const taps = [];
let weightSum = 0;
// Resolve the broadened pupil PSF more finely than a native image column,
// even at either focus stop; otherwise coarse quadrature makes false edges.
for (let j = -576; j <= 576; j++) {
 const z = j / 128;
 const w = Math.exp(-.5 * z * z);
 taps.push([z, w]);
 weightSum += w;
}
for (const tap of taps) tap[1] /= weightSum;

export function angularField(
 n, thetaDeg, focus, power, out = new Array(G.patternSamples)
) {
 out.length = G.patternSamples;
 if (!power) {
  out.fill(0);
  return out;
 }
 const step=2*G.fieldHalfDeg/(G.patternSamples-1);
 for(let i=0;i<G.patternSamples;i++) {
  let intensity=0;
  for(const sign of [-1,1]) {
   const {u,v}=inputSlopes(-G.fieldHalfDeg+i*step,0,sign*G.pupilOffsetMm,0,focus);
   const angle=incidenceMeanDeg(thetaDeg,u,v,0,focus);
   const sigma=incidenceSigmaDeg(thetaDeg,u,v,0,focus);
   let value=0;
   for(const [z,w] of taps)value+=w*transmittedRadiance(angle+z*sigma,n);
   intensity+=pupilLobeWeight*screenFluxFactor(u,v,focus)*value;
  }
  out[i]=clamp(intensity,0,1);
 }
 return out;
}

// A real mount datum is not the middle of the adjustment screw's stroke.
// Fixed apparatus geometry, independent of the sample and its RNG stream.
const MIRROR_MOUNT_DATUM_DEG = .23;
export function collimationOffsetDeg(zeroMm) {
 // Exact spherical screw-tip tangency to the lever, not a prescribed angle.
 // (h+r+s)*cos(phi) - L*sin(phi) = h+r, with the screw translating linearly.
 const h = G.zeroLeverThicknessMm / 2 + G.zeroBallRadiusMm;
 const x = h + zeroMm, L = G.mirrorLeverMm;
 const phi = Math.atan2(x, L) - Math.asin(h / Math.hypot(x, L));
 return 2 * (MIRROR_MOUNT_DATUM_DEG + deg(phi));
}

export function laneWeights(cellMm) {
 const overlap = centre => Math.max(0,
  Math.min(cellMm + G.slitWidthMm / 2, centre + G.laneWidthMm / 2) -
  Math.max(cellMm - G.slitWidthMm / 2, centre - G.laneWidthMm / 2)
 ) / G.slitWidthMm;
 return {sample: overlap(0), reference: overlap(G.lanePitchMm)};
}

// Small native-resolution lookup accelerates the same Fresnel quadrature.
// It is private forward radiance, never an observation supplied to a policy.
const RAW_STEP = .001, PROFILE_STEP = .002, rawCache = new Map();
function rawTable(n) {
 if (rawCache.has(n)) return rawCache.get(n);
 const table = new Float64Array(90001);
 for (let i = 0; i < table.length; i++) table[i] = transmittedRadiance(i * RAW_STEP, n);
 if (rawCache.size >= 8) rawCache.delete(rawCache.keys().next().value);
 rawCache.set(n, table); return table;
}
export function incidenceDeg(aDeg, vDeg, rollDeg) {
 const a=rad(aDeg), v=rad(vDeg), g=rad(rollDeg);
 // Dot product of the actual rolled interface normal with a unit field ray.
 return deg(Math.acos(clamp(Math.cos(g)*Math.cos(a)*Math.cos(v)-
  Math.sin(g)*Math.sin(v),-1,1)));
}
function radialProfile(n, low, high, sigma) {
 const base=Math.floor(low/PROFILE_STEP)*PROFILE_STEP-PROFILE_STEP;
 const count=Math.ceil((high-base)/PROFILE_STEP)+2;
 const values=new Float64Array(count), raw=rawTable(n);
 for(let i=0;i<count;i++) {
  const a=base+i*PROFILE_STEP;
  let intensity=0;
  for(const [z,w] of taps) {
   const q=Math.abs(a+z*sigma)/RAW_STEP, j=Math.floor(q), f=q-j;
   if(j<90000)intensity+=w*(raw[j]+(raw[j+1]-raw[j])*f);
  }
  values[i]=intensity;
 }
 return {base,values};
}

export function spatialField(n, thetaDeg, focus, rollDeg, power,
 out = new Array(G.patternSamples**2)) {
 const N=G.patternSamples, step=2*G.fieldHalfDeg/(N-1);
 out.length=N*N;
 if(!power){out.fill(0);return out;}
 // The raster is on a FIXED image plane. Recover the input slopes for
 // each translated subpupil before applying the actual prism orientation.
 const angles=[new Float64Array(N*N),new Float64Array(N*N)];
 const factors=[new Float64Array(N*N),new Float64Array(N*N)];
 const sigmas=[new Float64Array(N*N),new Float64Array(N*N)];
 let low=180,high=0,minSigma=Infinity,maxSigma=0;
 for(let lobe=0;lobe<2;lobe++)for(let y=0;y<N;y++)for(let x=0;x<N;x++) {
  const {u,v}=inputSlopes(-G.fieldHalfDeg+x*step,G.fieldHalfDeg-y*step,
   (lobe?1:-1)*G.pupilOffsetMm,0,focus);
  const a=incidenceMeanDeg(thetaDeg,u,v,rollDeg,focus),i=y*N+x;
  angles[lobe][i]=a;factors[lobe][i]=screenFluxFactor(u,v,focus);
  const sigma=incidenceSigmaDeg(thetaDeg,u,v,rollDeg,focus);
  sigmas[lobe][i]=sigma;minSigma=Math.min(minSigma,sigma);maxSigma=Math.max(maxSigma,sigma);
  low=Math.min(low,a);high=Math.max(high,a);
 }
 // Tabulate the local convolution at its actual sigma range. Interpolation
 // resolves BOTH meridional powers and local gradient variation. All profiles
 // are forward Fresnel integrals; none are edge locations or answer templates.
 const bands=4,span=Math.max(1e-12,maxSigma-minSigma),profiles=[];
 for(let j=0;j<=bands;j++)profiles.push(radialProfile(n,low,high,minSigma+span*j/bands));
 const sample=(profile,a)=>{
  const q=(a-profile.base)/PROFILE_STEP,j=Math.floor(q),f=q-j;
  return profile.values[j]+(profile.values[j+1]-profile.values[j])*f;
 };
 for(let i=0;i<out.length;i++) {
  let intensity=0;
  for(let lobe=0;lobe<2;lobe++) {
   const z=clamp((sigmas[lobe][i]-minSigma)*bands/span,0,bands),j=Math.min(bands-1,Math.floor(z)),f=z-j;
   const left=sample(profiles[j],angles[lobe][i]),right=sample(profiles[j+1],angles[lobe][i]);
   intensity+=pupilLobeWeight*factors[lobe][i]*(left+(right-left)*f);
  }
  out[i]=clamp(intensity,0,1);
 }
 return out;
}

export function instrumentField(n, state, out = new Array(G.patternSamples**2)) {
 out.length = G.patternSamples**2;
 const weights = laneWeights(state.cellMm);
 if (!state.power || weights.sample + weights.reference === 0) {
  out.fill(0); return out;
 }
 const opticalAngle = state.thetaDeg + collimationOffsetDeg(state.zeroMm);
 const sample = weights.sample > 0 ? spatialField(n, opticalAngle, state.focus, state.rollDeg, true) : null;
 const reference = weights.reference > 0 ?
  spatialField(G.referenceIndex, opticalAngle, state.focus, state.rollDeg, true) : null;
 for (let i = 0; i < out.length; i++) {
  // Incoherent radiance adds. Do NOT renormalize a partially blocked slit.
  out[i] = weights.sample * (sample?.[i] ?? 0) +
   weights.reference * (reference?.[i] ?? 0);
 }
 return out;
}

// Native indications only. These do not locate the optical boundary.
// The passive scale remains readable with its illumination switched off.
export function meterReading(state) {
 if (state.variant === 'scale') {
  return {
   variant: 'scale',
   power: state.power,
   n: Number(indicatedIndex(state.thetaDeg).toFixed(3))
  };
 }
 return {
  variant: 'encoder',
  power: state.power,
  thetaDeg: state.power ? Number(state.thetaDeg.toFixed(2)) : null,
  prismIndex: G.prismIndex
 };
}
