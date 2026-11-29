import {G,receiverCoordinates} from './diffraction-geometry.js';
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const TAU=2*Math.PI;
const H=6.62607015e-34, C=299792458;
// 16-point Gauss-Legendre on [-1,1]. Subintervals limit phase advance to
// 12 radians, including the off-focus quadratic phase; no sinc-only texture.
const X=[.09501250983763744,.2816035507792589,.4580167776572274,.6178762444026438,.755404408355003,.8656312023878318,.9445750230732326,.9894009349916499];
const W=[.1894506104550685,.1826034150449236,.16915651939500254,.14959598881657673,.12462897125553388,.09515851168249278,.06225352393864789,.027152459411754095];
export function transfer(distance) {
 // Wire -- a -- thin lens f -- b -- detector. The Collins integral uses A,B.
 return {A:1-distance/G.focalMm,
  B:G.wireToLensMm+distance*(1-G.wireToLensMm/G.focalMm),
  C:-1/G.focalMm,D:1-G.wireToLensMm/G.focalMm};
}
export function fieldAt(y, diameter, {focus=G.focalMm,wireOffset=0}={}) {
 const {A,B,D}=transfer(focus),lambda=G.wavelengthNm*1e-6;
 const a=1/G.beamRadiusMm**2,b=Math.PI*A/(lambda*B),q=TAU/(lambda*B),c=q*y;
 const den=a*a+b*b,amp=Math.sqrt(Math.PI)/Math.pow(den,.25)*Math.exp(-c*c*a/(4*den));
 const phase=.5*Math.atan2(b,a)-c*c*b/(4*den);
 let re=amp*Math.cos(phase),im=amp*Math.sin(phase);
 // Derivative is evaluated from the same integral, not finite differencing an
 // unrendered sensor trace. It supplies the oblique receiver's angular response.
 const dr=-q*c*a/(2*den),di=-q*c*b/(2*den);
 let dyRe=dr*re-di*im,dyIm=dr*im+di*re;
 const lo=wireOffset-diameter/2,hi=wireOffset+diameter/2;
 const n=Math.max(1,Math.ceil(diameter*(Math.abs(c)+2*Math.abs(b)*Math.max(Math.abs(lo),Math.abs(hi)))/12));
 const half=diameter/(2*n);
 for(let j=0;j<n;j++){
  const mid=lo+(2*j+1)*half;
  for(let k=0;k<X.length;k++)for(const sign of [-1,1]){
   const u=mid+sign*half*X[k],weight=half*W[k]*Math.exp(-a*u*u),ph=b*u*u-c*u;
   const co=Math.cos(ph),si=Math.sin(ph);
   re-=weight*co;im-=weight*si;
   dyRe-=weight*q*u*si;dyIm+=weight*q*u*co;
  }
 }
 return {re,im,dyRe,dyIm,A,B,D};
}
function erf(x){
 const t=1/(1+.3275911*Math.abs(x));
 const p=(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t;
 return Math.sign(x)*(1-p*Math.exp(-x*x));
}
export function verticalFraction(focus){
 const {A,B}=transfer(focus),w=G.beamVerticalRadiusMm;
 const out=w*Math.hypot(A,G.wavelengthNm*1e-6*B/(Math.PI*w*w));
 return erf(G.pixelHeightMm/(Math.SQRT2*out));
}
export function faceIrradiance(s,diameter,capture,yaw=G.receiverYawDeg){
 const p=receiverCoordinates(s,capture.focus,yaw),lambda=G.wavelengthNm*1e-6;
 const v=fieldAt(p.transverse,diameter,{...capture,focus:p.axial});
 // Positive paraxial angular-response amplitude. For each incident component
 // theta=(D*y-u)/B, sqrt(cos(beta)-sin(beta)*theta) is expanded to first order.
 // Squaring the resulting field retains positivity, unlike clipping a signed
 // first-order Poynting flux. Independent quadrature bounds the omitted O(theta²).
 const tangent=p.sine/p.cosine,k=TAU/lambda;
 const common=1-.5*tangent*v.D*p.transverse/v.B,alpha=tangent/(2*k);
 const re=common*v.re-alpha*v.dyIm,im=common*v.im+alpha*v.dyRe;
 return p.cosine*(re*re+im*im)/(lambda*v.B)*verticalFraction(p.axial);
}
export function pixelMeanPower(s,diameter,capture,yaw=G.receiverYawDeg){
 // Each quadrature node lies on the actual sloping 2.50 um array pixel.
 const dx=Math.sqrt(3/5)*G.pixelMm/2;
 let integral=0;
 for(const [offset,w] of [[-dx,5/18],[0,4/9],[dx,5/18]])
  integral+=w*faceIrradiance(s+offset,diameter,capture,yaw);
 const inputNorm=G.beamRadiusMm*Math.sqrt(Math.PI/2);
 return G.powerW*capture.flux*G.pixelMm*integral/inputNorm;
}
export function pixelADU(index,diameter,capture,gain=1){
 if(capture.flux<1e-12)return G.darkADU;
 const power=pixelMeanPower(index*G.pixelMm,diameter,capture);
 const photonJ=H*C/(G.wavelengthNm*1e-9);
 const signal=power*G.neutralDensity*G.exposureS*G.quantumEfficiency/photonJ/G.electronsPerADU;
 return clamp(Math.round(G.darkADU+gain*signal),0,G.maxADU);
}
export function sensorProfile(diameter,capture,halfSpan,gain=1){
 const first=Math.max(-G.pixels/2,Math.ceil(-halfSpan/G.pixelMm));
 const last=Math.min(G.pixels/2-1,Math.floor(halfSpan/G.pixelMm));
 const stride=Math.max(1,Math.ceil((last-first)/1536));
 const points=[];
 for(let index=first;index<=last;index+=stride)
  points.push({x:Number((index*G.pixelMm).toFixed(5)),adu:pixelADU(index,diameter,capture,gain)});
 return {points,plotStepMm:stride*G.pixelMm};
}
export function cursorADU(x,diameter,capture,gain=1){
 // Ordinary linear interpolation of *sampled* pixels, not access to the field
// between pixels. The independently movable electronic cursor has a finer DRO.
 const u=x/G.pixelMm,i=Math.floor(u),f=u-i;
 return Math.round(pixelADU(i,diameter,capture,gain)*(1-f)+pixelADU(i+1,diameter,capture,gain)*f);
}
export function servo(position,velocity,target,dt,maxSpeed,min,max){
 const demand=clamp((target-position)*20,-maxSpeed,maxSpeed);
 const acceleration=clamp((demand-velocity)*50,-40,40);
 let v=velocity+acceleration*dt,p=position+v*dt;
 if((target-position)*(target-p)<=0){p=target;v=0;}
 if(p<=min){p=min;v=Math.max(0,v);}if(p>=max){p=max;v=Math.min(0,v);}
 return [p,v];
}
