import {G} from './geometry.js';
import {pixelTransmission} from './window.js';
import {littrowWavelength,littrowPixel,littrowDispersion,rippleOrders} from './grating.js';

export const clamp = (v,lo,hi) => Math.max(lo,Math.min(hi,v));
export const quantize = (v,q) => Math.round(v/q)*q;
export function balmerNm(electronNucleusMass, upper=3) {
 const reducedR=G.rydbergPerM/(1+electronNucleusMass);
 return 1e9/(reducedR*(1/4-1/(upper*upper))*G.airIndex);
}
export const BALMER = Object.freeze({
 H:balmerNm(G.electronProtonMass), D:balmerNm(G.electronDeuteronMass)
});
export function dopplerSigmaNm(lambdaNm, temperatureK, massKg) {
 return lambdaNm*Math.sqrt(1.380649e-23*temperatureK/massKg)/299792458;
}

// Normal CDF (absolute error < 8e-8); integrated top-hat slit convolution.
function erf(x) {
 const s=x<0?-1:1, a=Math.abs(x), t=1/(1+.3275911*a);
 return s*(1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t
  -.284496736)*t+.254829592)*t*Math.exp(-a*a));
}
const phi = z => Math.exp(-z*z/2)/Math.sqrt(2*Math.PI);
const cdf = z => .5*(1+erf(z/Math.SQRT2));
export function profileCDF(x, sigmaNm, slitWidthNm) {
 if(slitWidthNm<1e-9)return cdf(x/sigmaNm);
 const F=z=>z*cdf(z/sigmaNm)+sigmaNm*phi(z/sigmaNm);
 return clamp((F(x+slitWidthNm/2)-F(x-slitWidthNm/2))/slitWidthNm,0,1);
}
export function pixelFraction(lo,hi,center,sigma,slitWidth) {
 return Math.max(0,profileCDF(hi-center,sigma,slitWidth)
  -profileCDF(lo-center,sigma,slitWidth));
}
export function wavelengthAt(channel,device) {
 return device.centerNm+(channel-(G.channels-1)/2)*device.dispersionNm;
}

// Flux is integrated photon-equivalent count/s at the 20 µm reference slit.
// Optical blur and thermal Doppler broadening are Gaussian; the finite slit
// is a uniform aperture. Every component is normalized BEFORE pixel binning.
export function slitWidthNm(slitUm, dispersionNm) {
 // Image the entrance aperture onto the same 8 µm bins used by the CCD.
 // The factory magnification is fixed; wavelength scale comes from Ne.
 return slitUm*G.slitImageMagnification/G.pixelPitchUm*dispersionNm;
}
export function expectedSpectrum(settings,device) {
 const {source,slitUm,exposureS,level=1}=settings;
 const throughput=slitUm/20, slitWidth=slitWidthNm(slitUm,device.dispersionNm);
 const mP=1.67262192369e-27;
 let lines=[];
 if(source==='Ne')lines=G.standardNm.map((center,k)=>({
  center,flux:[150000,125000][k],
  sigma:Math.hypot(device.sigmaNm,dopplerSigmaNm(center,700,20.18*mP))
 }));
 if(source==='H+D')lines=[
  {center:BALMER.H,flux:device.hydrogenFlux,mass:mP},
  {center:BALMER.D,flux:device.deuteriumFlux,mass:2*mP}
 ].map(l=>({...l,sigma:Math.hypot(device.sigmaNm,
  dopplerSigmaNm(l.center,device.temperatureK,l.mass))}));
 return Array.from({length:G.channels},(_,i)=>{
  const lambda=wavelengthAt(i,device), half=device.dispersionNm/2;
  let light=source==='dark'?0:2400*device.dispersionNm;
  for(const l of lines)light+=l.flux*pixelFraction(lambda-half,lambda+half,
   l.center,l.sigma,slitWidth);
  return 96+.7*exposureS+light*exposureS*throughput*level;
 });
}

// Actual grating: central-Littrow camera geometry and lossless optical
// phase-ripple side orders. The older affine incident model above is retained
// as an explicitly separate component/conservation oracle.
export function diffractedSpectrum(settings,device) {
 const {source,slitUm,exposureS,level=1}=settings;
 const mp=1.67262192369e-27,slitPixels=slitUm*G.slitImageMagnification/G.pixelPitchUm;
 const opticalPixels=device.sigmaNm/device.dispersionNm;
 let lines=[];
 if(source==='Ne')lines=G.standardNm.map((center,j)=>({center,flux:[150000,125000][j],mass:20.18*mp,temp:700}));
 if(source==='H+D')lines=[
  {center:BALMER.H,flux:device.hydrogenFlux,mass:mp,temp:device.temperatureK},
  {center:BALMER.D,flux:device.deuteriumFlux,mass:2*mp,temp:device.temperatureK}
 ];
 const components=lines.flatMap(line=>rippleOrders(line.center).map(order=>{
  const center=littrowPixel(order.lambda,device),slope=littrowDispersion(center,device);
  const thermal=dopplerSigmaNm(line.center,line.temp,line.mass)*(order.lambda/line.center)/slope;
  return {center,flux:line.flux*order.weight,sigma:Math.hypot(opticalPixels,thermal)};
 }));
 return Array.from({length:G.channels},(_,p)=>{
  const width=littrowWavelength(p+.5,device)-littrowWavelength(p-.5,device);
  // Locally flat incoherent continuum is unchanged by the lossless phase
  // response to far better than its stated flatness accuracy. Pixel bandwidth
  // follows the actual nonlinear wavelength geometry.
  let light=source==='dark'?0:2400*width;
  for(const c of components)light+=c.flux*pixelFraction(p-.5,p+.5,c.center,c.sigma,slitPixels);
  return 96+.7*exposureS+light*exposureS*(slitUm/20)*level;
 });
}
// Only incident photons traverse the cover; dark charge and bias do not.
export function detectedSpectrum(settings,device) {
 const dark=96+.7*settings.exposureS;
 return diffractedSpectrum(settings,device).map((mean,p)=>
  dark+(mean-dark)*pixelTransmission(p));
}

export function digitize(expected,random) {
 return expected.map(mean=>{
  const u=Math.max(1e-12,random()), v=random();
  const gaussian=Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v);
  // High-count Poisson limit plus independent 2-count read noise.
  // The 96-count electronic pedestal is not a Poisson photon population.
  const count=mean+Math.sqrt(Math.max(0,mean-96)+G.readNoiseCount**2)*gaussian;
  return clamp(Math.round(count),0,G.adcMax);
 });
}

// Charge packets are held for one serial clock period. This is the exact
// sampled solution of tau * dv/dt = input - v, not an image-space blur.
export const serialRetention = () => Math.exp(-G.readoutSeconds/(G.channels*G.serialTimeConstantS));
export function serialResponse(samples,q=serialRetention()) {
 let memory=0;
 return samples.map(input=>(memory=q*memory+(1-q)*input));
}
// Calibrated logarithmic voltage converter after the linear front end.
// Ground rail is zero; all operating signal+pedestal samples are positive.
export function logConverter(linearCount) {
 return G.logScaleCount*Math.log1p(Math.max(0,linearCount)/G.logKneeCount);
}
export function serialDigitize(expected,random) {
 const q=serialRetention();let memory=0;
 return expected.map(mean=>{
  const u=Math.max(1e-12,random()),v=random();
  const radius=Math.sqrt(-2*Math.log(u)),angle=2*Math.PI*v;
  // Independent photon and amplifier fluctuations. Reuse the two normal
  // variates of the same Box-Muller pair; no new target/nuisance RNG draws.
  const population=Math.max(0,mean-96);
  const packet=population+Math.sqrt(population)*radius*Math.cos(angle);
  memory=q*memory+(1-q)*packet;
  // The same 2-linear-count amplifier noise is upstream of the converter;
  // its ADC-code noise therefore follows the physical logarithmic slope.
  const linear=96+memory+G.readNoiseCount*radius*Math.sin(angle);
  return clamp(Math.round(logConverter(linear)),0,G.adcMax);
 });
}

// Generic detector gate arithmetic; no peak finder, isotope fit or ratio.
export function gateMeasurement(frame,left,right,baseline=0) {
 if(!frame)return null;
 const lo=Math.min(left,right), hi=Math.max(left,right), n=hi-lo+1;
 let raw=0,moment=0,clipped=false;
 for(let i=lo;i<=hi;i++) {
  raw+=frame[i]; moment+=i*(frame[i]-baseline);
  clipped ||= frame[i]===G.adcMax;
 }
 const net=raw-baseline*n;
 let centroid=net>5*Math.sqrt(raw+n*G.readNoiseCount**2)?moment/net:null;
 if(centroid!==null&&(centroid<lo||centroid>hi))centroid=null;
 return {left,right,n,raw,mean:quantize(raw/n,.01),
  net:Math.round(net),centroid:centroid===null?null:quantize(centroid,.01),
  leftCount:frame[left],rightCount:frame[right],clipped};
}
