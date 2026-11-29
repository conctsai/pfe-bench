import {B} from './band-geometry.js';
import {clamp} from './physics.js';
const H=6.62607015e-34, C=299792458, K=1.380649e-23, SIGMA=5.670374419e-8;

// Hemispherical Planck exitance, W m^-2, integrated over a finite rectangular filter.
// Simpson quadrature is in metres, not micrometres. No unobserved-band extrapolation.
export function bandExitance(temperatureK, lowUM, highUM, intervals=48) {
 if (!(temperatureK>0 && lowUM>0 && highUM>lowUM) || intervals%2 || intervals<2)
  throw Error('Invalid spectral integral');
 const lo=lowUM*1e-6, dx=(highUM-lowUM)*1e-6/intervals;
 let sum=0;
 for(let j=0;j<=intervals;j++) {
  const l=lo+j*dx;
  const y=2*Math.PI*H*C*C/(l**5*Math.expm1(H*C/(l*K*temperatureK)));
  sum+=(j===0||j===intervals?1:j%2?4:2)*y;
 }
 return sum*dx/3;
}
export function sourceDerivative(T, ambientK, powerW) {
 const loss=B.conductanceWK*(T-ambientK)+B.sourceEmissivity*SIGMA
  *B.coolingAreaMM2*1e-6*(T**4-ambientK**4);
 return (powerW-loss)/B.heatCapacityJK;
}
export function heatStep(T, ambientK, powerW, dt) {
 const f=x=>sourceDerivative(x,ambientK,powerW);
 const k1=f(T), k2=f(T+dt*k1/2), k3=f(T+dt*k2/2), k4=f(T+dt*k3);
 return T+dt*(k1+2*k2+2*k3+k4)/6;
}
export function approach(x, target, speed, dt) {
 return x+clamp(target-x,-speed*dt,speed*dt);
}
export function circleOverlap(r, R, d) {
 d=Math.abs(d);
 if(d>=r+R) return 0;
 if(d<=Math.abs(R-r)) return Math.PI*Math.min(r,R)**2;
 const a=Math.acos(clamp((d*d+r*r-R*R)/(2*d*r),-1,1));
 const b=Math.acos(clamp((d*d+R*R-r*r)/(2*d*R),-1,1));
 return r*r*a+R*R*b-.5*Math.sqrt((-d+r+R)*(d+r-R)*(d-r+R)*(d+r+R));
}
export function filterFractions(angleDeg) {
 return B.bands.map((_,i)=>circleOverlap(B.beamRadius,B.filterRadius,
  2*B.filterPitchRadius*Math.abs(Math.sin((angleDeg-i*120)*Math.PI/360)))
  /(Math.PI*B.beamRadius**2));
}
export const shutterFraction = x => 1-circleOverlap(B.beamRadius,B.shutterRadius,x)
 /(Math.PI*B.beamRadius**2);
// Cosine-weighted hemisphere integral for a differential horizontal Lambertian patch
// looking up at a parallel disk. The finite beam is small relative to the 28 mm port.
export function portViewFactor(gap, radial=0, radius=B.portRadius) {
 if(gap===0) return radial<radius?1:radial===radius?.5:0;
 const a=gap**2+radial**2-radius**2;
 return .5*(1-a/Math.sqrt(a*a+4*gap**2*radius**2));
}
// Integrate the actual circular source entrance as seen from the illuminated patch.
// The detector has a wall-coated baffle: no direct sample-to-detector solid angle.
export function entranceLoss() {
 const t=B.entryRayMM, s=Math.sin(B.incidenceRad), c=Math.cos(B.incidenceRad);
 let sum=0;
 const nr=12, na=64;
 for(let j=0;j<nr;j++) for(let k=0;k<na;k++) {
  const r=B.entranceRadius*Math.sqrt((j+.5)/nr), a=2*Math.PI*(k+.5)/na;
  const x=-t*s+r*Math.cos(a)*c, y=r*Math.sin(a), z=t*c+r*Math.cos(a)*s;
  sum+=z*t/(Math.PI*(x*x+y*y+z*z)**2);
 }
 return sum*Math.PI*B.entranceRadius**2/(nr*na);
}
export const DIFFUSE_CAPTURE=1-entranceLoss();
export const capCoverage = slideMM => circleOverlap(B.trapRadius,B.capRadius,slideMM)
 /(Math.PI*B.trapRadius**2);
export function sphereA(band,capMM=0) {
 return 1-band.wallRho*(1-B.fs-B.fe-B.fd-B.ft)-band.capRho*B.ft*capCoverage(capMM);
}
export function sphereDetectorPower(incidentW, firstReflectedFraction, portRho, band,capMM=0) {
 // First wall bounce followed by an energy-conserving geometric series.
 // D includes wall, neutral cap and sample-port return. Detector intercepts fd.
 const D=1-sphereA(band,capMM)+portRho*B.fs;
 if(D>=1 || D<0) throw Error('Non-passive sphere');
 return incidentW*firstReflectedFraction*band.wallRho*B.fd/(1-D);
}
export function sourceBandPower(T, ambientK, band) {
 // Chopped excess over an ambient blade; lock-in scale is the half-cycle difference.
 // Radiance × source area × π NA² = exitance × area × NA² (small NA).
 return B.sourceEmissivity*(bandExitance(T,band.lowUM,band.highUM)
  -bandExitance(ambientK,band.lowUM,band.highUM))*B.sourceAreaMM2*1e-6
  *B.sourceNA**2*B.opticalTransmission*band.transmission;
}
export function footprintFraction(offset) {
 const a=B.beamRadius/Math.cos(B.incidenceRad), b=B.beamRadius, R=B.couponRadius;
 if(Math.abs(offset)+a<=R) return 1;
 if(Math.abs(offset)>=R+a) return 0;
 // Numerical overlap of the oblique (elliptical) top-hat spot and the coupon disk.
 let sum=0; const n=96;
 for(let j=0;j<n;j++) {
  const u=-Math.PI/2+(j+.5)*Math.PI/n, x=a*Math.sin(u);
  const y=Math.min(b*Math.cos(u),Math.sqrt(Math.max(0,R*R-(x+offset)**2)));
  sum+=2*y*a*Math.cos(u)*Math.PI/n;
 }
 return clamp(sum/(Math.PI*a*b),0,1);
}
// Projected solid angle of the tangent escape disk at the mirror reflection point.
// A finite quadrature also resolves the sliding neutral disk's partial coverage.
export function trapDiffuseLoss(gap=0,capMM=0) {
 if(capMM===0)return 0;
 const center=specularWallPoint(), origin=[B.sphereCenter[0]+gap*Math.tan(B.incidenceRad),B.sphereCenter[1],B.portZ-gap];
 const n=center.map((v,i)=>(v-B.sphereCenter[i])/B.radius);
 const u=[n[2],0,-n[0]], nr=16,na=64;
 let sum=0;
 for(let j=0;j<nr;j++)for(let k=0;k<na;k++) {
  const r=B.trapRadius*Math.sqrt((j+.5)/nr),a=2*Math.PI*(k+.5)/na;
  const x=r*Math.cos(a),y=r*Math.sin(a);
  if(Math.hypot(x-capMM,y)<=B.capRadius)continue;
  const v=center.map((p,i)=>p+u[i]*x+(i===1?y:0)-origin[i]);
  const rr=v.reduce((s,x)=>s+x*x,0), projected=v.reduce((s,x,i)=>s+x*n[i],0);
  sum+=Math.max(0,v[2]*projected)/(Math.PI*rr**2);
 }
 return sum*Math.PI*B.trapRadius**2/(nr*na);
}
export const TRAP_DIFFUSE_LOSS=trapDiffuseLoss(0,B.capTravelMM);
export const diffuseCaptureAtCap = (capMM,band) => DIFFUSE_CAPTURE-TRAP_DIFFUSE_LOSS
 +(TRAP_DIFFUSE_LOSS-(capMM===0?0:capMM===B.capTravelMM?TRAP_DIFFUSE_LOSS:trapDiffuseLoss(0,capMM)))*band.capRho/band.wallRho;
export function opticalCoupling(slideMM, liftMM, sampleRho, band,capMM=0,sampleSpecular=0) {
 const gap=B.liftMax-liftMM,hitX=gap*Math.tan(B.incidenceRad);
 const openLoss=gap===0?TRAP_DIFFUSE_LOSS:trapDiffuseLoss(gap,B.capTravelMM);
 const missing=capMM===0?0:gap===0&&capMM===B.capTravelMM?TRAP_DIFFUSE_LOSS:trapDiffuseLoss(gap,capMM);
 const trapLoss=openLoss-(openLoss-missing)*band.capRho/band.wallRho;
 const diffuseReturn=Math.max(0,portViewFactor(gap,hitX)-(1-DIFFUSE_CAPTURE)-trapLoss);
 const specularReturn=circleOverlap(B.beamRadius/Math.cos(B.incidenceRad),B.portRadius,
  2*gap*Math.tan(B.incidenceRad))/(Math.PI*(B.beamRadius/Math.cos(B.incidenceRad))**2);
 let first=0,portRho=0,filled=0,covered=0,goldFraction=0,sampleFraction=0;
 for(const station of B.stations) {
  const rho=station.id==='GOLD'?band.goldRho:station.id==='SAMPLE'?sampleRho:station.rho;
  const f=footprintFraction(hitX-slideMM+station.x);
  const a=circleOverlap(B.portRadius,B.couponRadius,slideMM-station.x)/(Math.PI*B.portRadius**2);
  const specular=station.specular?1:station.id==='SAMPLE'?sampleSpecular:0;
  // The reflected pencil reaches the tangent cap away from its axis if unseated.
  const beamShift=2*gap*Math.sin(B.incidenceRad);
  const specularCap=circleOverlap(B.beamRadius,B.capRadius,capMM-beamShift)/(Math.PI*B.beamRadius**2);
  first+=f*rho*((1-specular)*diffuseReturn+specular*specularReturn*specularCap*band.capRho/band.wallRho);portRho+=a*rho;
  filled+=f;covered+=a;
  if(station.id==='GOLD')goldFraction=f;
  if(station.id==='SAMPLE')sampleFraction=f;
 }
 first+=Math.max(0,1-filled)*.025*diffuseReturn;
 portRho=(portRho+Math.max(0,1-covered)*.025)*portViewFactor(gap);
 return {first,portRho,goldFraction,sampleFraction,diffuseReturn,specularReturn};
}
// The lower black cavity moves in Z with the platen but not in X. Its lip is
// below every moving bezel. Transmitted light is diffuse after volume scattering.
// A second upper-sphere encounter can also transmit, rather than disappear.
export function transmittedCoupling(slideMM,liftMM,sampleTau) {
 const gap=B.liftMax-liftMM,hitX=gap*Math.tan(B.incidenceRad);
 const capture=portViewFactor(B.collectorGapMM,hitX, B.collectorRadius);
 let direct=0,returnTau=0,covered=0,filled=0;
 for(const station of B.stations) {
  const tau=station.id==='SAMPLE'?sampleTau:station.tau??0;
  const f=footprintFraction(hitX-slideMM+station.x);
  const a=circleOverlap(B.portRadius,B.couponRadius,slideMM-station.x)/(Math.PI*B.portRadius**2);
  direct+=tau*f;returnTau+=tau*a;filled+=f;covered+=a;
 }
 return {direct:direct*capture,returnTau:returnTau*capture*portViewFactor(gap),
  capture,filled,covered};
}
export function collectorAbsorptance() {
 // Diffuse cavity radiosity: reflected energy either meets another black wall
 // or escapes through the mouth. The conical wall area follows its real asset.
 const r=B.collectorRadius,area=Math.PI*r*Math.hypot(r,B.collectorDepthMM);
 const escape=Math.PI*r*r/area,a=B.collectorWallAbsorptivity;
 return a/(1-(1-a)*(1-escape));
}
export function lowerCollectorPower(incidentW,upperDetectorW,transmission) {
 return collectorAbsorptance()*(incidentW*transmission.direct
  +upperDetectorW*B.fs/B.fd*transmission.returnTau);
}
// Photoconductor charge collection saturates smoothly at high photon flux.
// Electronic dark is additive after this passive, monotone transfer.
export const compressSignal=(linearMV,saturationMV)=>linearMV/(1+linearMV/saturationMV);

// Exact rotating-frame solution of a photoconductor/photodiode RC pole driven
// by the chopper fundamental. The displayed quadratures follow a separate RC.
export function carrierStep(value, input, frequencyHz, poleS, dt) {
 const q=2*Math.PI*frequencyHz*poleS, equilibrium=[input/(1+q*q),-input*q/(1+q*q)];
 const decay=Math.exp(-dt/poleS), a=2*Math.PI*frequencyHz*dt;
 const x=value[0]-equilibrium[0],y=value[1]-equilibrium[1];
 return [equilibrium[0]+decay*(x*Math.cos(a)+y*Math.sin(a)),
  equilibrium[1]+decay*(y*Math.cos(a)-x*Math.sin(a))];
}
export function temperatureScales(headC) {
 const delta=headC-B.referenceC;
 return {detector:1+B.detectorTempCoeff*delta,monitor:1+B.monitorTempCoeff*delta,
  saturation:1+B.saturationTempCoeff*delta};
}

const invertMatrix=(matrix,v)=>{
 const [[a,b],[c,d]]=matrix,det=a*d-b*c;
 return [(d*v[0]-b*v[1])/det,(-c*v[0]+a*v[1])/det];
};
// Analytical model oracles for physics tests, not public-reference inputs.
function modelBandOptics(band) {
 const {fs,fe,fd,ft}=B,diffuseCapture=DIFFUSE_CAPTURE,trapDiffuseLoss=TRAP_DIFFUSE_LOSS;
 const openA=1-band.wallRho*(1-fs-fe-fd-ft);
 const openDiffuse=diffuseCapture-trapDiffuseLoss;
 return {fs,openA,closedA:openA-band.capRho*ft,openDiffuse,
  closedDiffuse:openDiffuse+trapDiffuseLoss*band.capRho/band.wallRho};
}
export function mixQuadratures(detector,monitor,frequencyHz) {
 const q=2*Math.PI*frequencyHz*B.pickupS;
 const d=[detector[0]-q*monitor[1],detector[1]+q*monitor[0]];
 const apply=(A,v)=>A.map(row=>row[0]*v[0]+row[1]*v[1]);
 return [...apply(B.detectorMatrix,d),...apply(B.monitorMatrix,monitor)];
}
// Physics-test oracle with model coefficients. The measured public reference
// instead uses band-metrology.js and physical standards.
export function detectorBranches(r) {
 const band=B.bands.find(b=>b.id===r.readingBand);
 if(!band||!r.hasReading||r.overload)throw Error('No native held band reading');
 const rawD=[r.detectorXMV-r.zeroDXMV,r.detectorYMV-r.zeroDYMV];
 const rawM=[r.monitorXMV-r.zeroMXMV,r.monitorYMV-r.zeroMYMV];
 let d=invertMatrix(B.detectorMatrix,rawD),m=invertMatrix(B.monitorMatrix,rawM);
 const phase=r.readingPhaseDeg*Math.PI/180,c=Math.cos(phase),s=Math.sin(phase);
 const rotate=v=>[v[0]*c-v[1]*s,v[0]*s+v[1]*c];
 d=rotate(d);m=rotate(m);
 const omega=2*Math.PI*r.readingFrequencyHz,q=omega*B.pickupS;
 d=[d[0]+q*m[1],d[1]-q*m[0]];
 const poles=[band.poleFastS,band.poleSlowS].map(t=>omega*t);
 const H=poles.map(q=>[1/(1+q*q),-q/(1+q*q)]);
 const det=H[0][0]*H[1][1]-H[1][0]*H[0][1];
 const scales=temperatureScales(r.readingHeadC);
 const branches=[(d[0]*H[1][1]-d[1]*H[1][0])/det,
  (H[0][0]*d[1]-H[0][1]*d[0])/det].map(v=>v/scales.saturation);
 const monitor=Math.hypot(...m)*Math.sqrt(1+(omega*band.poleMonitorS)**2)
  *scales.detector/(scales.saturation*scales.monitor);
 return {branches,monitor};
}
export function fitOpticalTransfer(rows,band) {
 const {closedDiffuse:eta,closedA:A,fs}=modelBandOptics(band);
 return [0,1].map(branch=>{
  let xx=0,xy=0,xw=0,yw=0,sw=0;
  const scale=Math.max(...rows.map(r=>r.branches[branch]));
  for(const r of rows) {
   const D=r.branches[branch],x=(A-fs*r.rho)/(eta*r.rho*r.monitor),y=1/D,w=(D/scale)**4;
   xx+=w*x*x;xy+=w*x*y;xw+=w*x;yw+=w*y;sw+=w;
  }
  const det=xx*sw-xw*xw;
  if(det<=1e-12)throw Error('Optical standards do not span detector illumination');
  const slope=(xy*sw-xw*yw)/det,intercept=(xx*yw-xw*xy)/det;
  return {slope,intercept,reflection(D,M){return slope/(M*(1/D-intercept));}};
 });
}
export function resolveAngularReflectance(closed,open,band) {
 const {closedA:ac,openA:ao,closedDiffuse:ec,openDiffuse:eo,fs}=modelBandOptics(band);
 const sc=band.capRho/band.wallRho;
 const rho=(closed*ac-(ec-sc)*open*ao/eo)/(sc+closed*fs-(ec-sc)*open*fs/eo);
 const diffuse=open*(ao-fs*rho)/eo;
 return {rho,specularFraction:1-diffuse/rho};
}

// A measured reciprocal transfer surface. All parameters are fitted from native
// dark-subtracted reference readings at at least two source levels.
export function fitMeasuredTransfer(rows) {
 const A=Array.from({length:3},()=>[0,0,0,0]);
 const scale=Math.max(...rows.map(r=>r.detector));
 for(const r of rows) {
  const x=[1/(r.rho*r.monitor),1/r.monitor,1],y=1/r.detector;
  // Reciprocal voltage has uncertainty proportional to 1/D^2 at fixed mV
  // resolution. Weighting by D^4 keeps residuals in native voltage units.
  const weight=(r.detector/scale)**4;
  for(let i=0;i<3;i++){for(let j=0;j<3;j++)A[i][j]+=weight*x[i]*x[j];A[i][3]+=weight*x[i]*y;}
 }
 for(let i=0;i<3;i++) {
  let k=i;for(let j=i+1;j<3;j++)if(Math.abs(A[j][i])>Math.abs(A[k][i]))k=j;
  [A[i],A[k]]=[A[k],A[i]];const pivot=A[i][i];
  if(Math.abs(pivot)<1e-15)throw Error('Transfer standards do not identify flux dependence');
  for(let j=i;j<4;j++)A[i][j]/=pivot;
  for(let k=0;k<3;k++)if(k!==i){const q=A[k][i];for(let j=i;j<4;j++)A[k][j]-=q*A[i][j];}
 }
 const [a,b,c]=A.map(r=>r[3]);
 return {a,b,c,rho(detector,monitor){return a/(monitor*(1/detector-c)-b);}};
}
export function reflectanceFromReadings({gold, sample, dark, band,
 calibration={fs:B.fs,fe:B.fe,fd:B.fd,diffuseCapture:DIFFUSE_CAPTURE}}) {
 const ug=gold.detectorMV-dark.detectorMV, us=sample.detectorMV-dark.detectorMV;
 const mg=gold.monitorMV-dark.monitorMV, ms=sample.monitorMV-dark.monitorMV;
 if(!(ug>0 && us>=0 && mg>0 && ms>0)) throw Error('Positive, dark-subtracted signals required');
 const {fs,fe,fd,diffuseCapture}=calibration;
 const ratio=(us/ug)*(mg/ms), A=1-band.wallRho*(1-fs-fe-fd);
 const c=ratio/diffuseCapture*band.goldRho/(A-fs*band.goldRho);
 return A*c/(1+fs*c);
}
// Geometrical specular ray for audits. A mirror normal is +Z, not aimed at a detector.
export function specularWallPoint(gap=0) {
 const s=Math.sin(B.incidenceRad), c=Math.cos(B.incidenceRad);
 const p=[gap*Math.tan(B.incidenceRad),0,B.portZ-B.sphereCenter[2]-gap];
 const dot=p[0]*s+p[2]*c;
 const t=-dot+Math.sqrt(dot*dot+B.radius**2-p[0]**2-p[2]**2);
 return [B.sphereCenter[0]+p[0]+t*s,B.sphereCenter[1],B.sphereCenter[2]+p[2]+t*c];
}
