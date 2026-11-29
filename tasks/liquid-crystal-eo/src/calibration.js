import {recoverPulseLoad} from './pulse-calibration.js';
// Arithmetic based only on visible certificates and measured generator/RMS
// readings. No imports from private apparatus state or target physics.
const feedbackUA=16.000,feedbackMV=51.385158,currentPerDV=2*Math.PI*1000*330.0e-6;
const phases=Array.from({length:512},(_,i)=>{
 const p=2*Math.PI*(i+.5)/512;return {s:Math.sin(p),c:Math.cos(p)};
});
export function predictedBlank(generatorV,gain,limitV,darkUA,crossoverV) {
 if(generatorV===0)return Math.abs(feedbackMV*Math.asinh(darkUA/feedbackUA));
 const peak=Math.SQRT2*generatorV;let square=0;
 for(const p of phases) {
  const x=peak*p.s,t=Math.tanh(x/crossoverV);
  const z=Math.tanh(gain*(x-crossoverV*t)/limitV);
  const i=darkUA+currentPerDV*gain*peak*p.c*t*t*(1-z*z);
  const u=feedbackMV*Math.asinh(i/feedbackUA);square+=u*u;
 }
 return Math.sqrt(square/phases.length);
}
export function calibratedCellRMS(generatorV,fit) {
 const peak=Math.SQRT2*generatorV;let square=0;
 for(const p of phases) {
  const x=peak*p.s,y=x-fit.crossoverV*Math.tanh(x/fit.crossoverV);
  square+=Math.tanh(fit.gain*y/fit.limitV)**2;
 }
 return fit.limitV*Math.sqrt(square/phases.length);
}
function solve3(matrix,vector) {
 const a=matrix.map((row,i)=>[...row,vector[i]]);
 for(let col=0;col<3;col++) {
  let pivot=col;for(let row=col+1;row<3;row++)if(Math.abs(a[row][col])>Math.abs(a[pivot][col]))pivot=row;
  if(Math.abs(a[pivot][col])<1e-12)throw Error('Calibration Jacobian is singular');
  [a[col],a[pivot]]=[a[pivot],a[col]];
  const scale=a[col][col];for(let j=col;j<4;j++)a[col][j]/=scale;
  for(let row=0;row<3;row++)if(row!==col) {
   const f=a[row][col];for(let j=col;j<4;j++)a[row][j]-=f*a[col][j];
  }
 }
 return a.map(row=>row[3]);
}
export function fitDriver(zero,low,middle,high) {
 const points=[low,middle,high];
 if(zero.generatorV!==0||!points.every(p=>p.generatorV>0))throw Error('Need a zero and three nonzero measured amplitudes');
 const darkUA=feedbackUA*Math.sinh(zero.outputMV/feedbackMV);
 // Positive parameters; generic initial guesses, not private hardware values.
 let p=[Math.log(2),Math.log(16),Math.log(1)];
 const values=q=>points.map(o=>predictedBlank(o.generatorV,Math.exp(q[0]),Math.exp(q[1]),darkUA,Math.exp(q[2])));
 const residual=y=>points.map((o,i)=>o.outputMV-y[i]);
 const norm=r=>r.reduce((sum,v)=>sum+v*v,0);
 for(let iteration=0;iteration<24;iteration++) {
  const y=values(p),r=residual(y),cost=norm(r);
  if(Math.max(...r.map(Math.abs))<1e-7)break;
  const jac=points.map(()=>[]),eps=1e-4;
  for(let j=0;j<3;j++) {
   const plus=[...p],minus=[...p];plus[j]+=eps;minus[j]-=eps;
   const a=values(plus),b=values(minus);
   for(let i=0;i<3;i++)jac[i][j]=(a[i]-b[i])/(2*eps);
  }
  let step=solve3(jac,r);const largest=Math.max(...step.map(Math.abs));
  if(largest>.7)step=step.map(s=>s*.7/largest);
  let accepted=false;
  for(let f=1;f>=1/1024;f/=2) {
   const candidate=p.map((v,i)=>v+f*step[i]);
   const [g,h,d]=candidate.map(Math.exp);
   if(g<.05||g>20||h<2||h>100||d<.05||d>4)continue;
   if(norm(residual(values(candidate)))<cost) {p=candidate;accepted=true;break;}
  }
  if(!accepted)break;
 }
 if(Math.max(...residual(values(p)).map(Math.abs))>.01)throw Error('Driver calibration did not converge to the observed readings');
 return {gain:Math.exp(p[0]),limitV:Math.exp(p[1]),crossoverV:Math.exp(p[2]),darkUA};
}
// Values transcribed from the actual receiver plate, never private state.
export const receiverCertificate=Object.freeze({t1:.8500,t2:.2500,axisDeg:32.00,
 loadOhm:22000,shuntOhm:1e9,temperatureC:25});
export function opticalThroughput(angleDeg,c=receiverCertificate) {
 const a=(angleDeg-c.axisDeg)*Math.PI/180;
 return c.t1*Math.cos(a)**2+c.t2*Math.sin(a)**2;
}
export function generatedFromLoad(j,saturationUA,c=receiverCertificate) {
 const volts=c.loadOhm*j*1e-6,vt=1.380649e-23*(273.15+c.temperatureC)/1.602176634e-19;
 return j*(1+c.loadOhm/c.shuntOhm)+saturationUA*Math.expm1(volts/vt);
}
export function fitPhotovoltaic(rows,fit,c=receiverCertificate) {
 if(rows.length!==3||rows.some(r=>r.generatorV!==0))throw Error('This fit uses three zero-field analyzer observations');
 const currents=rows.map(r=>recoverPulseLoad(r,fit));
 const vt=1.380649e-23*(273.15+c.temperatureC)/1.602176634e-19;
 const matrix=rows.map((r,i)=>{
  const k=opticalThroughput(r.A,c),s=Math.sin(r.A*Math.PI/180)**2;
  return [k,k*s,-Math.expm1(c.loadOhm*currents[i]*1e-6/vt)];
 });
 const [p,q,saturationUA]=solve3(matrix,currents.map(j=>j*(1+c.loadOhm/c.shuntOhm)));
 if(!(p>0&&q>0&&saturationUA>0))throw Error('Optical load calibration is not physical: '+JSON.stringify({p,q,saturationUA,rows,currents}));
 return {p,q,saturationUA,observedLoadUA:currents};
}
export function recoverDC(outputMV,generatorV,fit) {
 let lo=0,hi=160;
 for(let i=0;i<40;i++) {
  const mid=(lo+hi)/2;
  if(predictedBlank(generatorV,fit.gain,fit.limitV,mid,fit.crossoverV)<outputMV)lo=mid;else hi=mid;
 }
 return (lo+hi)/2;
}
export function photoFromReading(row,fit,load,c=receiverCertificate) {
 const loadUA=recoverPulseLoad(row,fit);
 const generatedUA=generatedFromLoad(loadUA,load.saturationUA,c);
 return {loadUA,generatedUA,currentUA:generatedUA/opticalThroughput(row.A,c)};
}
// Bounded pure-function memoization of repeated certificate arithmetic only.
const generatorCache=new Map();
export function generatorForCellRMS(cellV,fit) {
 const key=[cellV,fit.gain,fit.limitV,fit.crossoverV].join(',');
 if(generatorCache.has(key))return generatorCache.get(key);
 let lo=0,hi=8;if(calibratedCellRMS(hi,fit)<cellV)throw Error('Finite cell endpoint is outside generator travel');
 for(let n=0;n<40;n++) {const mid=(lo+hi)/2;if(calibratedCellRMS(mid,fit)<cellV)lo=mid;else hi=mid;}
 const result=(lo+hi)/2;
 if(generatorCache.size>4096)generatorCache.clear();generatorCache.set(key,result);
 return result;
}
