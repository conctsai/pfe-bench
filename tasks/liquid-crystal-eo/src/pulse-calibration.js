// Public certificate arithmetic only; no world/physics/target-state imports.
export const pulseCertificate=Object.freeze({tauC:1.000,tauD:.10000});
const scaleMV=51.385158,scaleUA=16,currentPerDV=2*Math.PI*1000*330e-6;
function gauss(n) {
 const pairs=[];
 for(let i=1;i<=n;i++) {
  let x=Math.cos(Math.PI*(i-.25)/(n+.5)),dp=0;
  for(let k=0;k<12;k++) {
   let a=1,b=x;for(let j=2;j<=n;j++){const c=((2*j-1)*x*b-(j-1)*a)/j;a=b;b=c;}
   dp=n*(x*b-a)/(x*x-1);const dx=b/dp;x-=dx;if(Math.abs(dx)<1e-15)break;
  }
  pairs.push({x:(x+1)/2,w:1/((1-x*x)*dp*dp)});
 }
 return pairs;
}
const timeNodes=gauss(8);
let cacheKey='',cache=[];
function carrier(generatorV,fit) {
 const key=[generatorV,fit.gain,fit.limitV,fit.crossoverV].join(',');
 if(key!==cacheKey) {
  const peak=Math.SQRT2*generatorV;
  cache=generatorV===0?[0]:Array.from({length:128},(_,i)=>{
   const phase=Math.PI/2*(i+.5)/128,x=peak*Math.sin(phase),z=Math.tanh(x/fit.crossoverV);
   const v=Math.tanh(fit.gain*(x-fit.crossoverV*z)/fit.limitV);
   return currentPerDV*fit.gain*peak*Math.cos(phase)*z*z*(1-v*v);
  });cacheKey=key;
 }
 return cache;
}
function square(J,ac) {
 let value=0,derivative=0;
 for(let n=0;n<ac.length;n++) {
  const x=(J+ac[n])/scaleUA,y=(J-ac[n])/scaleUA;
  const u=scaleMV*Math.asinh(x),v=scaleMV*Math.asinh(y);
  value+=u*u+v*v;
  derivative+=u/Math.sqrt(1+x*x)+v/Math.sqrt(1+y*y);
 }
 return {value:value/(2*ac.length),derivative:derivative*scaleMV/(scaleUA*ac.length)};
}
function response(loadUA,generatorV,fit,options={}) {
 const t=options.elapsedS??.300,tauC=options.tauC??pulseCertificate.tauC,tauD=options.tauD??pulseCertificate.tauD;
 const memory=options.memoryUA??0,ac=carrier(generatorV,fit);
 let m=(options.blankMV===undefined?square(fit.darkUA,ac).value:options.blankMV**2)*Math.exp(-t/tauD),dm=0;
 for(const p of timeNodes) {
  const s=p.x*t,decay=Math.exp(-s/tauC),z=square(fit.darkUA+(loadUA-memory)*decay,ac);
  const weight=p.w*t/tauD*Math.exp(-(t-s)/tauD);m+=weight*z.value;dm+=weight*z.derivative*decay;
 }
 const value=Math.sqrt(m);return {value,slope:dm/(2*value)};
}
export function pulseReading(loadUA,generatorV,fit,options={}) {return response(loadUA,generatorV,fit,options).value;}
export function recoverPulseLoad(row,fit) {
 let lo=0,hi=80,j=10;
 for(let n=0;n<32;n++) {
  const {value,slope}=response(j,row.generatorV,fit,row),error=value-row.outputMV;
  if(Math.abs(error)<1e-9)return j;
  if(error>0)hi=j;else lo=j;
  const next=j-error/slope;j=Number.isFinite(next)&&next>lo&&next<hi?next:(lo+hi)/2;
 }
 if(hi-lo<1e-7)return (lo+hi)/2;
 throw Error('Positive opening-pulse inversion did not converge');
}
