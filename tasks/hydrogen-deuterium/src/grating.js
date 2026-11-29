// Optical component model. Fixed manufacturing condition; no RNG or target reads.
export const GRATING=Object.freeze({linesPerMm:1200,periodMm:3,opd1Nm:85,opd2Nm:30,maxOrder:6});
const spacingNm=1e6/GRATING.linesPerMm;

export function littrowWavelength(pixel,device) {
 const lc=device.centerNm,d=device.dispersionNm,x=pixel-511.5;
 const c=Math.sqrt(spacingNm*spacingNm-(lc/2)**2),u=d*x/c;
 return lc/2+(lc/2+d*x)/Math.sqrt(1+u*u);
}
export function littrowPixel(lambda,device) {
 const s0=device.centerNm/(2*spacingNm),c0=Math.sqrt(1-s0*s0);
 const s=(lambda-device.centerNm/2)/spacingNm,c=Math.sqrt(1-s*s);
 const tangent=(s*c0-c*s0)/(c*c0+s*s0);
 return 511.5+spacingNm*c0/device.dispersionNm*tangent;
}
export function littrowDispersion(pixel,device) {
 const lc=device.centerNm,d=device.dispersionNm,x=pixel-511.5;
 const c=Math.sqrt(spacingNm*spacingNm-(lc/2)**2),u=d*x/c,f=Math.sqrt(1+u*u);
 return d/f-(lc/2+d*x)*u*(d/c)/(f*f*f);
}

export function besselJ(order,x) {
 if(order<0)return (Math.abs(order)%2?-1:1)*besselJ(-order,x);
 let term=1;
 for(let j=1;j<=order;j++)term*=x/(2*j);
 let sum=term;
 for(let j=1;j<40;j++) {
  term*=-(x*x/4)/(j*(j+order));sum+=term;
  if(Math.abs(term)<1e-22)break;
 }
 return sum;
}
const cache=new Map();
export function rippleOrders(lambda) {
 if(cache.has(lambda))return cache.get(lambda);
 const a=2*Math.PI*GRATING.opd1Nm/lambda,b=2*Math.PI*GRATING.opd2Nm/lambda;
 const periodGrooves=GRATING.linesPerMm*GRATING.periodMm;
 const result=[];let power=0;
 // Jacobi-Anger expansion of exp(i[a sin(u)+b sin(2u)]).
 // Different wavelengths/entrance points are mutually incoherent; resolved
 // point-image diffraction orders add in intensity before slit broadening.
 for(let n=-GRATING.maxOrder;n<=GRATING.maxOrder;n++) {
  let amplitude=0;
  for(let j=-8;j<=8;j++)amplitude+=besselJ(n-2*j,a)*besselJ(j,b);
  const weight=amplitude*amplitude;
  result.push({order:n,lambda:lambda*(1+n/periodGrooves),weight});power+=weight;
 }
 // The omitted high orders are below metrological significance; tests bound
 // their total power independently by Fourier quadrature.
 for(const o of result)o.weight/=power;
 cache.set(lambda,result);
 return result;
}
