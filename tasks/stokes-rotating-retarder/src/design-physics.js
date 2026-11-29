import {G} from './design-geometry.js';
export const rad=d=>d*Math.PI/180;
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const nearest=(x,q)=>Math.round(x/q)*q;

// At each ray, the two opposed quartz wedges have common phase independent
// of position and signed differential phase delta0 + gradient*xi.
export function analysisCoefficients(stokes,encoder,cal){
 const alpha=rad(encoder-cal.plateZero),beta=rad(cal.analyzerAxis);
 let intensity=1,[q,u,v]=stokes;
 const D=cal.diattenuator;
 if(D){
  const xi=alpha+rad(D.axisOffset),cx=Math.cos(2*xi),sx=Math.sin(2*xi);
  const a=(D.parallel+D.perpendicular)/2,b=(D.parallel-D.perpendicular)/2,g=Math.sqrt(D.parallel*D.perpendicular);
  const p=cx*q+sx*u,t=-sx*q+cx*u,phase=rad(D.phase??0),outP=b+a*p;
  const outU=g*(Math.cos(phase)*t-Math.sin(phase)*v),outV=g*(Math.sin(phase)*t+Math.cos(phase)*v);
  intensity=a+b*p;q=cx*outP-sx*outU;u=sx*outP+cx*outU;v=outV;
 }
 const c=Math.cos(2*alpha),s=Math.sin(2*alpha),p=c*q+s*u,t=-s*q+c*u;
 const l=1/cal.extinction,angle=2*(alpha-beta);
 return {alpha,base:((1+l)*intensity+(1-l)*p*Math.cos(angle))/2,
  cosine:-(1-l)*t*Math.sin(angle)/2,sine:(1-l)*v*Math.sin(angle)/2};
}
export function transmittedFraction(stokes,encoder,cal,ray=[0,0]){
 const f=analysisCoefficients(stokes,encoder,cal);
 const delta=rad(cal.retardance+(cal.field?.gradient??0)*(ray[0]*Math.cos(f.alpha)+ray[1]*Math.sin(f.alpha)));
 return f.base+f.cosine*Math.cos(delta)+f.sine*Math.sin(delta);
}

// Actual finite-area pupil cells: 4x4 subpixel ray quadrature. Coordinates are
// at Q in (+Y,-Z); the signed unit relay reverses both CCD coordinates.
// Normalization is the full emitted truncated Gaussian, BEFORE sensor clipping.
export function createPupil(aperture=Math.min(G.retarderRadius,G.analyzerRadius,G.lensRadius)){
 const n=G.pixels,pitch=G.sensorWidth/n,m=4*n;
 const u=new Float64Array(m),v=new Float64Array(m),a=new Float64Array(m),b=new Float64Array(m);
 const au=new Float64Array(n),bv=new Float64Array(n),weights=new Float64Array(n*n),cells=[];
 for(let k=0;k<m;k++){
  u[k]=v[k]=-(k/4+.125-n/2)*pitch;
  a[k]=Math.exp(-2*(u[k]-G.beamU)**2/G.waist**2);
  b[k]=Math.exp(-2*(v[k]-G.beamV)**2/G.waist**2);
  au[Math.floor(k/4)]+=a[k];bv[Math.floor(k/4)]+=b[k];
 }
 const integral=Math.PI*G.waist**2/2*(1-Math.exp(-2*G.beamRadius**2/G.waist**2));
 const factor=pitch*pitch/(16*integral);
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  let mask=0,total=0;
  for(let y=0;y<4;y++)for(let x=0;x<4;x++){
   const U=u[4*i+x],V=v[4*j+y];
   if((U-G.beamU)**2+(V-G.beamV)**2<=G.beamRadius**2&&U*U+V*V<=aperture**2){
    mask|=1<<(4*y+x);total+=a[4*i+x]*b[4*j+y];
   }
  }
  const k=j*n+i;weights[k]=total*factor;if(mask)cells.push({i,j,k,mask});
 }
 return {n,pitch,u,v,a,b,au,bv,weights,cells,factor,
  cr:new Float64Array(m),ci:new Float64Array(m),rr:new Float64Array(m),ri:new Float64Array(m),
  crs:new Float64Array(n),cis:new Float64Array(n),rrs:new Float64Array(n),ris:new Float64Array(n),rates:new Float64Array(n*n)};
}
export function pupilWeights(aperture){return createPupil(aperture).weights;}

// Separable phase/illumination sums evaluate exactly the same 16 rays per
// cell without repeating trigonometric work for each pair. No target-based
// cached trace: this is evaluated at the actual evolving rotor angle.
export function pupilRates(stokes,encoder,cal,p){
 const f=analysisCoefficients(stokes,encoder,cal),g=rad(cal.field?.gradient??0),d0=rad(cal.retardance);
 const {n,u,v,a,b,cr,ci,rr,ri,crs,cis,rrs,ris,rates}=p;
 rates.fill(0);crs.fill(0);cis.fill(0);rrs.fill(0);ris.fill(0);
 const gu=g*Math.cos(f.alpha),gv=g*Math.sin(f.alpha);
 for(let k=0;k<4*n;k++){
  cr[k]=a[k]*Math.cos(d0+gu*u[k]);ci[k]=a[k]*Math.sin(d0+gu*u[k]);
  rr[k]=b[k]*Math.cos(gv*v[k]);ri[k]=b[k]*Math.sin(gv*v[k]);
  const cell=Math.floor(k/4);crs[cell]+=cr[k];cis[cell]+=ci[k];rrs[cell]+=rr[k];ris[cell]+=ri[k];
 }
 for(const cell of p.cells){
  const {i,j,k,mask}=cell;let C=0,S=0;
  if(mask===65535){C=crs[i]*rrs[j]-cis[i]*ris[j];S=cis[i]*rrs[j]+crs[i]*ris[j];}
  else for(let y=0;y<4;y++)for(let x=0;x<4;x++)if(mask&(1<<(4*y+x))){
   const ix=4*i+x,iy=4*j+y;C+=cr[ix]*rr[iy]-ci[ix]*ri[iy];S+=ci[ix]*rr[iy]+cr[ix]*ri[iy];
  }
  rates[k]=Math.max(0,f.base*p.weights[k]+p.factor*(f.cosine*C+f.sine*S));
 }
 return rates;
}

export function digitizeCells(energies,exposure,background){
 const pixels=new Uint16Array(energies.length),dark=background*exposure/energies.length,well=G.adcMax/G.gain;
 let sum=0,saturated=0,peakCode=0,peakIndex=0,decodedEnergy=0;
 for(let k=0;k<energies.length;k++){
  const charge=energies[k]+dark;if(charge>=well)saturated++;
  const voltage=G.biasADU+G.logSlope*Math.log1p(Math.min(well,Math.max(0,charge))/G.referenceEnergy);
  const code=clamp(Math.round(voltage),0,G.adcMax);pixels[k]=code;sum+=code;
  if(code>peakCode){peakCode=code;peakIndex=k;}
  decodedEnergy+=G.referenceEnergy*Math.expm1((code-G.biasADU)/G.logSlope);
 }
 // Internal energy diagnostic only; the native facade does not expose it.
 return {pixels,peakCode,peakIndex,power:nearest(decodedEnergy/exposure,.0001),adcSum:sum,saturated,overload:saturated>0};
}
export function digitizePupil(energy,exposure,background,weights){
 return digitizeCells(Float64Array.from(weights,w=>energy*w),exposure,background);
}
export function thermalStep(temperature,on,dt){
 const t=G.thermal,tau=t.resistance*t.capacity,equilibrium=t.ambient+(on?t.heat*t.resistance:0),e=Math.exp(-dt/tau);
 return {temperature:equilibrium+(temperature-equilibrium)*e,integral:equilibrium*dt+(temperature-equilibrium)*tau*(1-e)};
}
export function sourceGain(temperature){return Math.exp(G.thermal.coefficient*(temperature-G.thermal.ambient));}
export function motorStep(angle,omega,demand,dt){
 const e=Math.exp(-dt/G.motorTau),next=demand+(omega-demand)*e;
 return {angle:angle+demand*dt+(omega-demand)*G.motorTau*(1-e),omega:next};
}
