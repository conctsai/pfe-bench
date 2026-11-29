import {G} from './geometry.js';

// Analytic Fourier integral of the known binary-mask/aperture calibration,
// evaluated for a trial sinusoidal angular amplitude. It is NOT a trace or
// a target input. Angles here are mechanical degrees, time phase in radians.
// carrier = 2*bright area/aperture area - 1; theta=A*sin(u).
export function overlapHarmonic(k,A,width) {
 if(A<=0)return 0;
 const primitive=u=>-.5*(Math.cos((2*k+1)*u)/(2*k+1)+Math.cos((2*k-1)*u)/(2*k-1));
 let sum=0;
 for(let j=0;;j++) {
  const edge=G.encoder.pitchDeg*(.25+j/2),a=edge-width/2,b=edge+width/2;
  if(a>=A)break;
  const lo=Math.asin(Math.max(0,a)/A),hi=Math.asin(Math.min(1,b/A));
  sum+=(j%2?-1:1)*(primitive(hi)-primitive(lo));
 }
 return 4*A*sum/(k*Math.PI*width);
}
export function boundedMinimum(fn,lo,hi,step) {
 let x=lo,value=fn(x);
 for(let q=lo+step;q<=hi+step/2;q+=step) {
  const v=fn(Math.min(q,hi));if(v<value){x=Math.min(q,hi);value=v;}
 }
 let a=Math.max(lo,x-step),b=Math.min(hi,x+step);
 for(let i=0;i<35;i++) {
  const c=a+(b-a)/3,d=b-(b-a)/3;
  if(fn(c)<fn(d))b=d;else a=c;
 }
 x=(a+b)/2;return {x,value:fn(x)};
}
