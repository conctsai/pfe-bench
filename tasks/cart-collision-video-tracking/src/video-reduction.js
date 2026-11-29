// Author/human reduction of acquired position/time and printed calibration only.
// No apparatus state, private targets, frame arrays or physics imports.
export function leastSquares(rows, values) {
  const n=rows[0].length, Q=[],R=Array.from({length:n},()=>Array(n).fill(0));
  for(let j=0;j<n;j++) {
    const v=rows.map(r=>r[j]);
    for(let k=0;k<j;k++) {
      R[k][j]=v.reduce((s,x,i)=>s+x*Q[k][i],0);
      v.forEach((_,i)=>v[i]-=R[k][j]*Q[k][i]);
    }
    R[j][j]=Math.hypot(...v);
    if(R[j][j]<1e-10) throw Error('Unidentifiable measurement window');
    Q.push(v.map(x=>x/R[j][j]));
  }
  const b=Q.map(q=>q.reduce((s,x,i)=>s+x*values[i],0)),x=Array(n).fill(0);
  for(let j=n-1;j>=0;j--) x[j]=(b[j]-R[j].reduce((s,v,k)=>s+(k>j?v*x[k]:0),0))/R[j][j];
  return x;
}
const basis=(g,t)=>{const f=-Math.expm1(-g*t)/g;return [f,(t-f)/g];};
export function reduceBrakedVideo(before,after,calibration) {
  const g=calibration.map(p=>1000*p.coefficientNSpM/p.massG);
  if(before.length<3||after.length<3||g.some(x=>!(x>0))) throw Error('Insufficient calibrated observations');
  const lo=before.at(-1).t,hi=after[0].t;
  if(!(lo<hi)||before.some((p,i)=>i&&p.t<=before[i-1].t)||after.some((p,i)=>i&&p.t<=after[i-1].t))
    throw Error('Observed branches do not bracket an impact');
  const ratio=calibration[0].massG/calibration[1].massG;
  const initialB=before.reduce((s,p)=>s+p.xB,0)/before.length;
  // At a trial contact time all coefficients are linear: xAc,uA,vA,aA,xBc,aB.
  // Momentum gives vB=(mA/mB)(uA-vA) because B was observed at rest.
  // The finite brake forces carry no impulse in the hard-contact limit.
  function fit(tc) {
    const rows=[],values=[];
    for(const p of before) {
      const[f,h]=basis(g[0],p.t-tc);
      rows.push([1,f,0,-h,0,0]);values.push(p.xA);
    }
    for(const p of after) {
      const[f,h]=basis(g[0],p.t-tc),[fb,hb]=basis(g[1],p.t-tc);
      rows.push([1,0,f,h,0,0]);values.push(p.xA);
      rows.push([0,ratio*fb,-ratio*fb,0,1,-hb]);values.push(p.xB);
    }
    // One independent stationary-B coordinate, not N artificial replicates.
    rows.push([0,0,0,0,1,0]);values.push(initialB);
    const a=leastSquares(rows,values),residuals=rows.map((r,i)=>r.reduce((s,x,j)=>s+x*a[j],0)-values[i]);
    return {a,residuals,cost:residuals.reduce((s,x)=>s+x*x,0),tc};
  }
  // Bounded scalar minimization; repeatable arithmetic, not an event lookup.
  const gr=(Math.sqrt(5)-1)/2;
  let l=lo,h=hi,c=h-gr*(h-l),d=l+gr*(h-l),fc=fit(c),fd=fit(d);
  for(let i=0;i<70;i++) {
    if(fc.cost<fd.cost) {h=d;d=c;fd=fc;c=h-gr*(h-l);fc=fit(c);}
    else {l=c;c=d;fc=fd;d=l+gr*(h-l);fd=fit(d);}
  }
  const result=fit((l+h)/2),[xA,uA,vA,aA,xB,aB]=result.a,tc=result.tc;
  const vB=ratio*(uA-vA);
  const velocity=(v,a,g,dt)=>v*Math.exp(-g*dt)-a*(-Math.expm1(-g*dt))/g;
  return {e:(vB-vA)/uA,contactTimeS:tc,uA:uA/1000,uB:0,vA:vA/1000,vB:vB/1000,
    journalAccelerationMMPS2:[aA,aB],gammaPerS:g,
    stationaryBResidualMM:xB-initialB,contactSeparationMM:xB-xA,
    maxFitResidualMM:Math.max(...result.residuals.map(Math.abs)),
    lastVelocitiesMMPS:[velocity(vA,-aA,g[0],after.at(-1).t-tc),velocity(vB,aB,g[1],after.at(-1).t-tc)]};
}
