import {TDR} from './tdr-geometry.js';
// Exact passive RC state-space diagonalization. In capacitor-energy
// coordinates the generator/load matrix is symmetric, with real causal poles.
export function relaxationModes(ciF,branches,z=50){
 const n=1+branches.length,A=Array.from({length:n},()=>Array(n).fill(0)),V=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>+(i===j)));
 A[0][0]=-(1/z+branches.reduce((s,b)=>s+b.cdF/b.tauS,0))/ciF;
 branches.forEach((b,j)=>{A[j+1][j+1]=-1/b.tauS;A[0][j+1]=A[j+1][0]=Math.sqrt(b.cdF/ciF)/b.tauS;});
 for(let sweep=0;sweep<40;sweep++){
  let p=0,q=1,m=0;for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(Math.abs(A[i][j])>m){m=Math.abs(A[i][j]);p=i;q=j;}
  if(m<1e-12)break;const angle=.5*Math.atan2(2*A[p][q],A[q][q]-A[p][p]),c=Math.cos(angle),s=Math.sin(angle);
  const pp=A[p][p],qq=A[q][q],pq=A[p][q];A[p][p]=c*c*pp-2*s*c*pq+s*s*qq;A[q][q]=s*s*pp+2*s*c*pq+c*c*qq;A[p][q]=A[q][p]=0;
  for(let i=0;i<n;i++)if(i!==p&&i!==q){const ip=A[i][p],iq=A[i][q];A[i][p]=A[p][i]=c*ip-s*iq;A[i][q]=A[q][i]=s*ip+c*iq;}
  for(let i=0;i<n;i++){const ip=V[i][p],iq=V[i][q];V[i][p]=c*ip-s*iq;V[i][q]=s*ip+c*iq;}
 }
 return A.map((a,i)=>({tauS:-1/a[i],K:2*V[0][i]**2/(z*ciF*a[i]**2)}));
}
function roundedStep(t,l,r){
 if(t<=0)return 0;if(!r)return -Math.expm1(-t/l);
 if(Math.abs(l-r)<1e-7*Math.max(l,r))return 1-Math.exp(-t/l)*(1+t/l);
 return (l*(-Math.expm1(-t/l))-r*(-Math.expm1(-t/r)))/(l-r);
}
export function rampResponse(t,modes,riseS=0){return modes.reduce((s,m)=>s+m.K*roundedStep(t,m.tauS,riseS),0);}
export function incidentAt(t,widthUs,riseS){
 const T=widthUs*1e-6;const f=t=>t<=0?0:t-riseS*(-Math.expm1(-t/riseS));
 return TDR.incidentV/T*(f(t)-2*f(t-T)+f(t-2*T));
}
export function hardenedCrest(widthUs,ciF,branches,riseS){return TDR.incidentV/(widthUs*1e-6)*rampResponse(widthUs*1e-6,relaxationModes(ciF,branches),riseS);}
export function hardenedTrace(widthUs,ciF,branches,riseS,points=181){
 const T=widthUs*1e-6,m=relaxationModes(ciF,branches);
 return Array.from({length:points},(_,i)=>{const t=(-.15+3*i/(points-1))*T,a=incidentAt(t,widthUs,riseS);
 const d=TDR.incidentV/T*(rampResponse(t,m,riseS)-2*rampResponse(t-T,m,riseS)+rampResponse(t-2*T,m,riseS));
 return {timeUs:t*1e6,incidentMv:a*1000,reflectedMv:(a-d)*1000,deficitUv:d*1e6};});
}
// Deterministic damped least squares in positive log parameters. All targets
// are actual public displayed amplitudes; broad starting boxes are independent
// of specimen seeds.
function fit(rows,model,starts){
 let best=null;
 const objective=x=>rows.reduce((s,r)=>s+((model(r,x)-r.deficitUv)/Math.max(r.deficitUv,1))**2,0);
 for(const start of starts){
  let x=start.map(Math.log),lambda=.01,score=objective(x);
  for(let iteration=0;iteration<80;iteration++){
   const ys=rows.map(r=>model(r,x)),J=rows.map((r,i)=>x.map((v,j)=>{const t=[...x];t[j]+=.0001;return (model(r,t)-ys[i])/.0001/Math.max(r.deficitUv,1);}));
   const residual=rows.map((r,i)=>(ys[i]-r.deficitUv)/Math.max(r.deficitUv,1)),n=x.length;
   const M=Array.from({length:n},(_,i)=>Array.from({length:n+1},(_,j)=>j===n?-J.reduce((s,a,k)=>s+a[i]*residual[k],0):J.reduce((s,a)=>s+a[i]*a[j],0)+(i===j?lambda:0)));
   for(let k=0;k<n;k++){let p=k;for(let i=k+1;i<n;i++)if(Math.abs(M[i][k])>Math.abs(M[p][k]))p=i;[M[p],M[k]]=[M[k],M[p]];const v=M[k][k];for(let j=k;j<=n;j++)M[k][j]/=v;for(let i=0;i<n;i++)if(i!==k){const v=M[i][k];for(let j=k;j<=n;j++)M[i][j]-=v*M[k][j];}}
   const next=x.map((v,j)=>Math.max(-40,Math.min(0,v+Math.max(-1,Math.min(1,M[j][n]))))),ns=objective(next);
   if(ns<score){x=next;score=ns;lambda=Math.max(1e-10,lambda*.3);if(score<1e-14)break;}else lambda*=4;
  }
  if(!best||score<best.score)best={x,score};
 }
 return {...best,values:best.x.map(Math.exp)};
}
export function calibrateFixture(air,oil,riseUs){
 const rise=riseUs*1e-6;
 const airModel=(r,x)=>hardenedCrest(r.widthUs,Math.exp(x[0]),[{cdF:Math.exp(x[1]),tauS:Math.exp(x[2])}],rise)*1e6;
 const a=fit(air,airModel,[[1e-11,6e-11,5e-6],[2e-11,1e-10,2e-5],[5e-12,2e-11,1e-6]]);
 const [airCiF,parasiticF,parasiticTauS]=a.values;
 const o=fit(oil,(r,x)=>hardenedCrest(r.widthUs,Math.exp(x[0]),[{cdF:parasiticF,tauS:parasiticTauS}],rise)*1e6,[[airCiF*2]]);
 const vacuumF=(o.values[0]-airCiF)/(TDR.referenceEps-1),strayF=airCiF-vacuumF;
 if(!(vacuumF>0&&strayF>0))throw Error('Invalid reference calibration');
 return {vacuumF,strayF,parasiticF,parasiticTauS,riseS:rise,airFitResidual:a.score,oilFitResidual:o.score};
}
export function fitSample(rows,cal){
 const model=(r,x)=>{const fill=r.immersionMm/60,ci=cal.strayF+cal.vacuumF*(1+fill*(TDR.backgroundEps-1));
 return hardenedCrest(r.widthUs,ci,[{cdF:cal.parasiticF,tauS:cal.parasiticTauS},{cdF:Math.exp(x[0])*fill,tauS:Math.exp(x[1])}],cal.riseS)*1e6;};
 const f=fit(rows,model,[[cal.vacuumF*100,2e-5],[cal.vacuumF*50,8e-5],[cal.vacuumF*200,2e-4]]);
 return {deltaF:f.values[0],tauUs:f.values[1]*1e6,residual:f.score};
}

export function riseFromRawCursor(widthUs,incidentMv){let lo=1e-10,hi=.01;for(let i=0;i<70;i++){const r=(lo+hi)/2,v=incidentAt(widthUs*1e-6,widthUs,r)*1000;if(v>incidentMv)lo=r;else hi=r;}return (lo+hi)/2*1e6;}
export function rawFixtureCalibration(rows,certifiedC0PF,riseUs){
 const c0=certifiedC0PF*1e-12,rise=riseUs*1e-6;
 const model=(r,x)=>Math.exp(x[3])*hardenedCrest(r.widthUs,Math.exp(x[0])+(r.medium==='AIR'?1:TDR.referenceEps)*c0,[{cdF:Math.exp(x[1]),tauS:Math.exp(x[2])}],rise)*1e6;
 const f=fit(rows,model,[[6e-12,60e-12,9e-6,1.2],[3e-12,100e-12,20e-6,1],[10e-12,30e-12,3e-6,1.4]]);
 return {vacuumF:c0,strayF:f.values[0],parasiticF:f.values[1],parasiticTauS:f.values[2],gain:f.values[3],riseS:rise,residual:f.score};
}
