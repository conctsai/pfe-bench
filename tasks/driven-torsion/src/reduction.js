import {G} from './geometry.js';
import {boundedMinimum} from './aperture-reduction.js';
import {logHarmonics} from './log-reduction.js';
// Reusable quadrature of the fixed visible calibration, never measured data.
const calibrationIntegrals=new Map();
function harmonics(A,ch) {
 const key=ch+':'+A;
 if(!calibrationIntegrals.has(key))calibrationIntegrals.set(key,logHarmonics(A,ch,7));
 return calibrationIntegrals.get(key);
}

// Calculator reductions of selected, displayed ADC samples. No world state,
// trajectory buffer, true mechanical angle or specimen parameter is used.
function solve(matrix,rhs) {
 const a=matrix.map((r,i)=>[...r,rhs[i]]),n=rhs.length;
 for(let j=0;j<n;j++) {
  let p=j;for(let i=j+1;i<n;i++)if(Math.abs(a[i][j])>Math.abs(a[p][j]))p=i;
  [a[j],a[p]]=[a[p],a[j]];
  const v=a[j][j];if(Math.abs(v)<1e-12)throw Error('Unresolved calibration fit');
  for(let k=j;k<=n;k++)a[j][k]/=v;
  for(let i=0;i<n;i++)if(i!==j) {
   const s=a[i][j];for(let k=j;k<=n;k++)a[i][k]-=s*a[j][k];
  }
 }
 return a.map(r=>r[n]);
}
export function calibrateInputs(samples,originAgeSeconds) {
 const w=2*Math.PI*G.reference.frequencyHz;
 const rows=samples.map(p=>[1,Math.sin(w*(originAgeSeconds+p.timeSeconds)),Math.cos(w*(originAgeSeconds+p.timeSeconds))]);
 const gram=Array.from({length:3},(_,j)=>Array.from({length:3},(_,k)=>rows.reduce((s,r)=>s+r[j]*r[k],0)));
 const result={};
 for(const [channel,key] of [['A','A_V'],['B','B_V']]) {
  const [dc,s,c]=solve(gram,Array.from({length:3},(_,j)=>rows.reduce((v,r,i)=>v+r[j]*samples[i][key],0)));
  const spec=G.frontend[channel],coupling=spec.coupleR*spec.coupleC;
  const phase=Math.atan2(c,s),low=Math.tan(Math.atan(1/(w*coupling))-phase)/w;
  const hp=w*coupling/Math.sqrt(1+(w*coupling)**2);
  const gain=Math.hypot(s,c)*Math.sqrt(1+(w*low)**2)/(G.reference.amplitudeV*hp);
  if(!(low>0&&gain>0))throw Error('Unresolved REF phase/gain calibration');
  result[channel]={low,coupling,gain,dc,phase};
 }
 return result;
}
function response(channel,w,calibration) {
 const c=calibration[channel],a=w*c.low,b=w*c.coupling;
 const den=(1+a*a)*(1+b*b);
 return {re:c.gain*(b*b+a*b)/den,im:c.gain*(b-a*b*b)/den};
}
export function intensityAmplitude(samples,f,calibration) {
 if(!calibration)throw Error('Measured REF calibration is required for this reduction');
 const N=15,rows=samples.map(p=>{
  const row=[1];for(let k=1;k<=7;k++)row.push(Math.cos(4*Math.PI*k*f*p.timeSeconds),Math.sin(4*Math.PI*k*f*p.timeSeconds));
  return row;
 });
 const gram=Array.from({length:N},(_,j)=>Array.from({length:N},(_,k)=>rows.reduce((s,r)=>s+r[j]*r[k],0)));
 const coefficients=key=>solve(gram,Array.from({length:N},(_,j)=>rows.reduce((s,r,i)=>s+r[j]*(samples[i][key]-G.frontend.biasV),0)));
 const A=coefficients('A_V'),B=coefficients('B_V');
 const rawA=Math.hypot(A[1],A[2]),rawB=Math.hypot(B[1],B[2]);
 if(Math.max(rawA,rawB)<1.5*G.encoder.adcQuantumV)return {resolved:false,A:null};
 const observations=[];
 for(const [ch,v] of [['A',A],['B',B]]) {
  for(let k=1;k<=7;k++) {
   const h=response(ch,4*Math.PI*k*f,calibration);
   observations.push({k,ch,scale:Math.hypot(h.re,h.im),amplitude:Math.hypot(v[2*k-1],v[2*k])});
  }
 }
 const residual=amplitude=>observations.reduce((sum,p)=>sum+
  (p.scale*Math.abs(harmonics(amplitude,p.ch)[p.k-1])-p.amplitude)**2,0);
 // Search the physical travel, not a private specimen/target range. Distinct
 // slit widths and harmonics disambiguate the calibrated fringe branches.
 const fit=boundedMinimum(residual,0,G.stopDeg,.01);
 return {resolved:true,A:fit.x,residualV:Math.sqrt(fit.value/observations.length),
  branch:'log-current finite-aperture harmonics',rawA,rawB};
}
export function responseFit(points) {
 const x0=points.reduce((s,p)=>s+p.f*p.f,0)/points.length;
 const scale=Math.max(...points.map(p=>Math.abs(p.f*p.f-x0)));
 const rows=points.map(p=>{const x=(p.f*p.f-x0)/scale;return [1,x,x*x];});
 const ys=points.map(p=>1/(p.A*p.A));
 const gram=Array.from({length:3},(_,j)=>Array.from({length:3},(_,k)=>rows.reduce((s,r)=>s+r[j]*r[k],0)));
 const [C,B,A]=solve(gram,Array.from({length:3},(_,j)=>rows.reduce((s,r,i)=>s+r[j]*ys[i],0)));
 const xp=x0-scale*B/(2*A),minimum=C-B*B/(4*A),curvature=A/(scale*scale);
 if(!(xp>0&&minimum>0&&curvature>0))throw Error('No resolved mechanical response maximum');
 const width=Math.sqrt(minimum/curvature),naturalSquared=Math.sqrt(xp*xp+minimum/curvature);
 return {frequency:Math.sqrt(xp),low:Math.sqrt(xp-width),high:Math.sqrt(xp+width),
  Q:Math.sqrt(naturalSquared/(2*(naturalSquared-xp)))};
}
