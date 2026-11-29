// Author arithmetic on native held voltages and the markings of physical standards.
// This module deliberately has no access to world, seed, geometry or instrument coefficients.
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
export const nativeDetector=r=>[r.detectorXMV-r.zeroDXMV,r.detectorYMV-r.zeroDYMV];
export const nativeMonitor=r=>[r.monitorXMV-r.zeroMXMV,r.monitorYMV-r.zeroMYMV];

function leastSquares(rows,values) {
 const n=rows[0].length,columns=Array.from({length:n},(_,j)=>rows.map(r=>r[j]));
 const scales=columns.map(c=>Math.hypot(...c));
 const Q=[],R=Array.from({length:n},()=>Array(n).fill(0));
 for(let j=0;j<n;j++) {
  let v=columns[j].map(x=>x/scales[j]);
  for(let pass=0;pass<2;pass++)for(let k=0;k<j;k++) {
   const c=dot(Q[k],v);R[k][j]+=c;v=v.map((x,i)=>x-c*Q[k][i]);
  }
  R[j][j]=Math.hypot(...v);
  if(!(R[j][j]>1e-10))throw Error('Measured standards have insufficient span');
  Q.push(v.map(x=>x/R[j][j]));
 }
 const answer=Q.map(q=>dot(q,values));
 for(let j=n-1;j>=0;j--) {
  for(let k=j+1;k<n;k++)answer[j]-=R[j][k]*answer[k];
  answer[j]/=R[j][j];
 }
 return answer.map((x,j)=>x/scales[j]);
}

export function fitNativeTransfer(rows,pickup) {
 const zero=nativeDetector(pickup),top=nativeDetector(rows.at(-1).reading).map((x,i)=>x-zero[i]);
 const magnitude=Math.hypot(...top),direction=top.map(x=>x/magnitude);
 const scalar=r=>dot(nativeDetector(r).map((x,i)=>x-zero[i]),direction)/magnitude;
 const y=rows.map(r=>scalar(r.reading));
 // Two saturating populations give a quadratic denominator at a fixed carrier
 // condition. Neither their poles nor the bridge gains need to be supplied.
 const [a,b,c,d]=leastSquares(rows.map((r,i)=>{
  const x=r.rho;return [x,x*x,-y[i]*x,-y[i]*x*x];
 }),y);
 const value=x=>(a*x+b*x*x)/(1+c*x+d*x*x);
 for(let i=0;i<rows.length;i++)if(Math.abs(value(rows[i].rho)-y[i])*magnitude>.04)
  throw Error('Native transfer residual exceeds display uncertainty');
 function equivalent(reading) {
  const target=scalar(reading);
  if(target<-.001)throw Error('Negative dark-subtracted optical signal');
  let lo=0,hi=1;
  for(let i=0;i<60;i++){const mid=(lo+hi)/2;if(value(mid)<target)lo=mid;else hi=mid;}
  const x=(lo+hi)/2;
  if(Math.abs(value(x)-target)*magnitude>.05)throw Error('Reading not bracketed by passive standards');
  return x;
 }
 return {equivalent,value};
}
export function fitNativeTransmission(rows,pickup) {
 return fitNativeTransfer(rows.map(r=>({rho:r.tau,reading:r.reading})),pickup);
}
export function nativeFluxCoordinate(reading,transfer,kc) {
 const x=transfer.equivalent(reading);return x/(1-kc*x);
}
export function fitNativeReturn(reference,upperTransfer,lowerTransfer,kc,baselineRho) {
 const z0=baselineRho/(1-kc*baselineRho);
 const z=nativeFluxCoordinate(reference.upper,upperTransfer,kc);
 const ratio=lowerTransfer.equivalent(reference.lower)/reference.tau;
 const gamma=(ratio-1)/(z-ratio*z0);
 if(!(gamma>0&&gamma<1))throw Error('Transmission return reference violates passivity');
 return {gamma,z0};
}
export function nativeTransmission(upper,lower,upperTransfer,lowerTransfer,kc,returnFit) {
 const z=nativeFluxCoordinate(upper,upperTransfer,kc),{gamma,z0}=returnFit;
 return lowerTransfer.equivalent(lower)*(1+gamma*z0)/(1+gamma*z);
}

function reciprocalLine(rows,transfer) {
 return leastSquares(rows.map(r=>[1/r.rho,1]),rows.map(r=>1/transfer.equivalent(r.reading)));
}
export function fitNativeOptics(mirrors,openDiffuse,transfer) {
 const [mirrorSlope,mirrorIntercept]=reciprocalLine(mirrors,transfer);
 const u=1/mirrorSlope,kc=mirrorIntercept/(1-mirrorSlope);
 const [openSlope,openIntercept]=reciprocalLine(openDiffuse,transfer);
 const t=1/openSlope,ko=t*(kc-openIntercept);
 if(!(u>0&&u<1&&kc>0&&kc<1&&ko>0&&ko<kc&&t>0&&t<1))
  throw Error('Measured optical references violate passivity');
 return {u,kc,ko,t};
}
export function nativeReflectance(closed,open,transfer,optics) {
 const {u,kc,ko,t}=optics,xc=transfer.equivalent(closed),xo=transfer.equivalent(open);
 const zc=xc/(1-kc*xc),diffuse=xo/(1-kc*xo)/t;
 return (zc-(1-u)*diffuse)/(u+kc*zc-(1-u)*ko*diffuse);
}
