// Inversion uses ONLY camera readings and the public calibration certificate.
// Forward optics live separately in design-physics.js.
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
  const a=rad(r.angle-calibration.plateZero),span=rad(r.smear??0);
  // Encoder-latched exposure span; constant-velocity rectangular shutter MTF.
  return [1,sinc(span)*Math.cos(2*a),sinc(span)*Math.sin(2*a),
   sinc(2*span)*Math.cos(4*a),sinc(2*span)*Math.sin(4*a)];
 });
 const M=Array.from({length:5},()=>Array(5).fill(0)),y=Array(5).fill(0);
 X.forEach((x,k)=>{for(let i=0;i<5;i++){y[i]+=x[i]*(rows[k].power-dark);for(let j=0;j<5;j++)M[i][j]+=x[i]*x[j];}});
 const coefficients=solve(M,y);
 const residualRMS=Math.sqrt(X.reduce((v,x,k)=>v+(rows[k].power-dark-x.reduce((z,t,j)=>z+t*coefficients[j],0))**2,0)/rows.length);
 return {coefficients,residualRMS};
}
export function inferStokes(rows,calibration,dark) {
 const fit=fitHarmonics(rows,calibration,dark);
 const [C,c2,s2,c4,s4]=fit.coefficients;
 const b=rad(2*calibration.analyzerAxis),c=Math.cos(b),s=Math.sin(b);
 const d=rad(calibration.retardance),dc=(1+Math.cos(d))/2,dh=(1-Math.cos(d))/2;
 const leak=1/calibration.extinction;
 const M1=(c*c4+s*s4)/dh,M2=(-s*c4+c*s4)/dh;
 // Positive sign is fixed by slow-axis +delta and Im(conj(E0)*E1).
 const M3=(-s*c2+c*s2)/Math.sin(d);
 const K=(C-dc*(M1*c+M2*s))/(1+leak);
 if(!(K>0))throw Error('No identifiable incident intensity after dark subtraction');
 const unconstrained=[M1,M2,M3].map(v=>v/(K*(1-leak)));
 const norm=Math.hypot(...unconstrained);
 // Physical projection only compensates ADC/encoder quantization at |s|=1.
 const normalized=unconstrained.map(v=>v/Math.max(1,norm));
 return {...fit,dark,effectiveS0mW:2*K,unconstrained,normalized,
  orthogonalSecondHarmonic:c*c2+s*s2};
}
