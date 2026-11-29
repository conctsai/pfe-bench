// Inversion uses ONLY camera readings and the public calibration certificate.
// Forward optics live separately in design-physics.js.
import {fieldDesignRow} from './design-field-metrology.js';
const rad=d=>d*Math.PI/180;
const sinc=x=>Math.abs(x)<1e-10?1:Math.sin(x)/x;
function solve(matrix,rhs){
 const n=rhs.length,a=matrix.map((r,j)=>[...r,rhs[j]]);
 for(let k=0;k<n;k++){
  let p=k;for(let j=k+1;j<n;j++)if(Math.abs(a[j][k])>Math.abs(a[p][k]))p=j;
  if(Math.abs(a[p][k])<1e-10)throw Error('Angles do not identify all Stokes components');
  [a[k],a[p]]=[a[p],a[k]];
  const d=a[k][k];for(let j=k;j<=n;j++)a[k][j]/=d;
  for(let i=0;i<n;i++)if(i!==k){const f=a[i][k];for(let j=k;j<=n;j++)a[i][j]-=f*a[k][j];}
 }
 return a.map(r=>r[n]);
}
export function fitHarmonics(rows,calibration,dark) {
 if(rows.length<5)throw Error('Insufficient independent intensities');
 const X=rows.map(r=>{
  if(r.overload||!Number.isFinite(r.power))throw Error('Saturated or missing CCD reading');
  if(!Number.isFinite(r.endAngle)||!Number.isFinite(r.travel))throw Error('Missing shutter-edge encoder readings');
  const span=rad(r.travel),a=rad(r.endAngle-r.travel/2-calibration.plateZero);
  // Raw CLOSE latch -> central angle, only in steady RUN or settled HOLD.
  // Both harmonics average over the same rectangular exposure, but differently.
  return [1,sinc(span)*Math.cos(2*a),sinc(span)*Math.sin(2*a),
   sinc(2*span)*Math.cos(4*a),sinc(2*span)*Math.sin(4*a)];
 });
 const M=Array.from({length:5},()=>Array(5).fill(0)),y=Array(5).fill(0);
 X.forEach((x,k)=>{for(let i=0;i<5;i++){y[i]+=x[i]*(rows[k].power-dark);for(let j=0;j<5;j++)M[i][j]+=x[i]*x[j];}});
 const coefficients=solve(M,y);
 const residualRMS=Math.sqrt(X.reduce((v,x,k)=>v+(rows[k].power-dark-x.reduce((z,t,j)=>z+t*coefficients[j],0))**2,0)/rows.length);
 return {coefficients,residualRMS};
}
// Invert the printed logarithmic detector law, not a hidden linear channel.
export function pixelPower(frame,calibration){
 const code=frame?.code??frame?.peakCode;
 if(!frame||frame.overload||!Number.isFinite(code))throw Error('Missing or saturated native DN');
 const d=calibration.detector;
 return d.referenceEnergyNJ*1e-6*Math.expm1((code-d.bias)/d.slope)/frame.exposure;
}
export function radiometricRows(rows,calibration,darkFrame){
 const dark=pixelPower(darkFrame,calibration),source=calibration.source;
 return rows.map(r=>({...r,power:(pixelPower(r,calibration)-dark)
  /Math.exp(source.coefficient*(r.temperature-source.referenceTemperature))}));
}
export function inferNativeStokes(rows,calibration,darkFrame){
 const linear=radiometricRows(rows,calibration,darkFrame);
 if(!calibration.field?.gradient)return inferStokes(linear,calibration,0);
 return inferFieldStokes(linear,calibration);
}
export function inferFieldStokes(linear,calibration){
 if(linear.length<4)throw Error('Insufficient independent optical projections');
 const X=linear.map(r=>fieldDesignRow(r,calibration)),M=Array.from({length:4},()=>Array(4).fill(0)),rhs=Array(4).fill(0);
 X.forEach((x,k)=>{for(let i=0;i<4;i++){rhs[i]+=x[i]*linear[k].power;for(let j=0;j<4;j++)M[i][j]+=x[i]*x[j];}});
 const coefficients=solve(M,rhs),I=coefficients[0];if(!(I>0))throw Error('No incident intensity identified');
 const unconstrained=coefficients.slice(1).map(v=>v/I),norm=Math.hypot(...unconstrained);
 const normalized=unconstrained.map(v=>v/Math.max(1,norm));
 const residualRMS=Math.sqrt(X.reduce((v,x,k)=>v+(linear[k].power-x.reduce((s,t,j)=>s+t*coefficients[j],0))**2,0)/linear.length);
 return {coefficients,effectiveS0mW:I,unconstrained,normalized,residualRMS,dark:0};
}

export function inferStokes(rows,calibration,dark) {
 const fit=fitHarmonics(rows,calibration,dark);
 const [C,c2,s2,c4,s4]=fit.coefficients;
 const beta=rad(2*calibration.analyzerAxis),c=Math.cos(beta),s=Math.sin(beta);
 const D=calibration.diattenuator??{parallel:1,perpendicular:1,axisOffset:45,phase:0};
 if(Math.abs(D.axisOffset-45)>1e-8||Math.abs(D.phase)>1e-8)
  throw Error('This arithmetic reduction requires the certified 45-degree, zero-phase input layer');
 const meanT=(D.parallel+D.perpendicular)/2,diffT=(D.parallel-D.perpendicular)/2;
 const geometricT=Math.sqrt(D.parallel*D.perpendicular),d=rad(calibration.retardance);
 const dc=(geometricT+meanT*Math.cos(d))/2,dh=(geometricT-meanT*Math.cos(d))/2;
 const leak=1/calibration.extinction;
 const M1=(c*c4+s*s4)/dh,M2=(-s*c4+c*s4)/dh,L=M1*c+M2*s;
 const K=(C-dc*L)/((1+leak)*meanT);
 // D's polarization-dependent S0 contributes to the same second harmonic
 // as circular polarization. Subtract that known matrix contribution before
 // normalizing. Both D transmissions and the layer order are native calibration.
 const M3=(-s*c2+c*s2+diffT*(1+leak)/(1-leak)*L+(1-leak)*diffT*Math.cos(d)*K)
  /(geometricT*Math.sin(d));
 if(!(K>0))throw Error('No identifiable incident intensity after dark subtraction');
 const unconstrained=[M1,M2,M3].map(v=>v/(K*(1-leak)));
 const norm=Math.hypot(...unconstrained);
 // Physical projection only compensates ADC/encoder quantization at |s|=1.
 const normalized=unconstrained.map(v=>v/Math.max(1,norm));
 return {...fit,dark,effectiveS0mW:2*K,unconstrained,normalized,
  orthogonalSecondHarmonic:c*c2+s*s2-diffT*(1+leak)/(1-leak)*(-s*M1+c*M2)};
}
