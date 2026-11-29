// Reference-only data reduction. Inputs are manually selected, displayed ADC
// readings and marked physical standards, never specimen or seed state.
import {TDR} from './tdr-geometry.js';
import {incidentAt} from './tdr-hardened.js';
import {STANDARD_PF,instrumentPoint} from './tdr-instrument.js';

export function fitRaw(rows,model,starts,scale=100) {
 const objective=x=>rows.reduce((sum,r)=>sum+((model(r,x)-r.value)/scale)**2,0);
 let best;
 for(const start of starts) {
  let x=start.map(Math.log),score=objective(x),lambda=.001;
  for(let iteration=0;iteration<100;iteration++) {
   const y=rows.map(r=>model(r,x)),n=x.length;
   const J=rows.map((r,i)=>x.map((_,j)=>{
    const next=[...x];next[j]+=.0001;
    return (model(r,next)-y[i])/(.0001*scale);
   }));
   const M=Array.from({length:n},(_,i)=>Array.from({length:n+1},(_,j)=>j===n?
    -J.reduce((s,a,k)=>s+a[i]*(y[k]-rows[k].value)/scale,0):
    J.reduce((s,a)=>s+a[i]*a[j],0)+(i===j?lambda:0)));
   for(let k=0;k<n;k++) {
    let p=k;for(let i=k+1;i<n;i++)if(Math.abs(M[i][k])>Math.abs(M[p][k]))p=i;
    [M[k],M[p]]=[M[p],M[k]];
    const pivot=M[k][k];for(let j=k;j<=n;j++)M[k][j]/=pivot;
    for(let i=0;i<n;i++)if(i!==k){const v=M[i][k];for(let j=k;j<=n;j++)M[i][j]-=v*M[k][j];}
   }
   const next=x.map((v,j)=>Math.max(-40,Math.min(14,v+Math.max(-1,Math.min(1,M[j][n]))))),nextScore=objective(next);
   if(nextScore<score) {
    x=next;score=nextScore;lambda=Math.max(1e-12,lambda*.3);
    if(Math.max(...M.map(a=>Math.abs(a[n])))<1e-8)break;
   }else lambda=Math.min(1e12,lambda*4);
  }
  if(!best||score<best.score)best={x,score,values:x.map(Math.exp)};
 }
 return {...best,maxResidual:Math.max(...rows.map(r=>Math.abs(model(r,best.x)-r.value)))};
}
export function rawSourceCalibration(rows) {
 const fit=fitRaw(rows,(r,x)=>Math.exp(x[1])/TDR.incidentV*incidentAt(r.timeUs*1e-6,r.widthUs,Math.exp(x[0]))*1000,
  [[.5e-6,.8],[3e-6,1],[10e-6,1.4]],1000);
 return {riseS:fit.values[0],sourceV:fit.values[1],sourceResidualMv:fit.maxResidual};
}
export function rawReceiverCalibration(rows,source) {
 const fit=fitRaw(rows,(r,x)=>instrumentPoint(r.timeUs,r.widthUs,r.input==='STANDARD'?STANDARD_PF*1e-12:1e-15,[],
  {...source,gain:Math.exp(x[0]),receiverS:Math.exp(x[1]),feedthrough:Math.exp(x[2])}).bridgeUv,
  [[1,.7e-6,60e-6],[1.4,.3e-6,30e-6],[.8,2e-6,100e-6]]);
 return {...source,gain:fit.values[0],receiverS:fit.values[1],feedthrough:fit.values[2],residualUv:fit.maxResidual};
}
export function rawProbeCalibration(rows,receiver) {
 const fit=fitRaw(rows,(r,x)=>instrumentPoint(r.timeUs,r.widthUs,Math.exp(x[0])+Math.exp(x[3])*(r.medium==='AIR'?1:TDR.referenceEps),
  [{cdF:Math.exp(x[1]),tauS:Math.exp(x[2])}],receiver).bridgeUv,
  [[5e-12,60e-12,8e-6,2e-12],[10e-12,100e-12,20e-6,4e-12],[3e-12,30e-12,2e-6,1e-12]]);
 return {...receiver,vacuumF:fit.values[3],strayF:fit.values[0],parasiticF:fit.values[1],parasiticTauS:fit.values[2],fixtureResidualUv:fit.maxResidual};
}
export function rawPartialCalibration(rows,cal) {
 const fit=fitRaw(rows,(r,x)=>instrumentPoint(r.timeUs,r.widthUs,cal.strayF+cal.vacuumF*(1+Math.exp(x[0])*(TDR.referenceEps-1)),
  [{cdF:cal.parasiticF,tauS:cal.parasiticTauS}],cal).bridgeUv,[[.4],[.7],[.9]]);
 return {...cal,partialFraction:fit.values[0],geometryResidualUv:fit.maxResidual};
}
export function rawSampleInversion(rows,cal) {
 const model=(r,x)=>{
  const f=r.depthMm===82?1:cal.partialFraction;
  return instrumentPoint(r.timeUs,r.widthUs,cal.strayF+cal.vacuumF+f*Math.exp(x[3]),
   [{cdF:cal.parasiticF,tauS:cal.parasiticTauS},{cdF:Math.exp(x[r.depthMm===82?1:0]),tauS:Math.exp(x[2])}],cal).bridgeUv;
 };
 const fit=fitRaw(rows,model,[[100e-12,180e-12,20e-6,5e-12],[200e-12,300e-12,80e-6,10e-12],[50e-12,100e-12,200e-6,2e-12]]);
 return {tauUs:fit.values[2]*1e6,partialDeltaPF:fit.values[0]*1e12,fullDeltaPF:fit.values[1]*1e12,
  instantaneousExcessPF:fit.values[3]*1e12,residualUv:fit.maxResidual};
}
