import {H} from './hay-geometry.js';
import {z,divide} from './hay-physics.js';
import {K,add,sub,mul,scale,abs2,windingImpedance,frequency} from './hay-coupled-physics.js';

export const REFERENCES=Object.freeze({resistanceOhm:1000,capacitanceNF:100});

export function substitutionPhasors(m) {
 const f=frequency(m.frequencyHz*(m.band?10:1));
 const w=2*Math.PI*f;
 const winding=windingImpedance({...m,frequencyHz:m.frequencyHz*(m.band?10:1)});
 const test=m.specimen===0?winding.terminal:
  m.specimen===1?z():m.specimen===3?z(REFERENCES.resistanceOhm):
  z(0,-1/(w*REFERENCES.capacitanceNF*1e-9));
 const sense=divide(z(1000),z(1+1000/K.detectorOhm,w*1000*K.detectorPF*1e-12));
 const series=add(test,z(K.sourceOhm+K.leadROhm,w*K.leadLmH*.001));
 const current=m.specimen===2?z():divide(z(m.power?H.sourceRmsV:0),add(series,sense));
 const voltage=mul(current,sense);
 const phase=-w*.000020;
 const detected=scale(mul(voltage,z(Math.cos(phase),Math.sin(phase))),1000*K.detectorGain);
 const iw=divide(mul(current,winding.terminal),winding.series);
 const loop=divide(mul(z(0,-w*winding.M),iw),z(K.loopROhm,w*K.loopLuH*1e-6));
 const terminalV=mul(current,winding.terminal);
 const heat=m.specimen===0?abs2(iw)*winding.rw+abs2(loop)*K.loopROhm+
  abs2(terminalV)*winding.dielectric.relaxation.re:0;
 return {f,w,current,voltage,detected,heat};
}

// A three-terminal linear fixture is a fractional-linear impedance transfer.
// OPEN, SHORT and a marked resistor identify it without instrument coefficients.
export function measuredImpedance({open,short,resistor,sample},resistanceOhm) {
 const ds=sub(short,open),dr=sub(resistor,open),dx=sub(sample,open);
 const B=divide(z(resistanceOhm),sub(divide(ds,dr),z(1)));
 return sub(divide(mul(ds,B),dx),B);
}

function leastSquares(matrix,rhs) {
 const n=matrix[0].length,scales=Array.from({length:n},(_,j)=>
  Math.hypot(...matrix.map(row=>row[j])));
 if(scales.some(x=>!(x>0)))throw Error('Public observations are rank deficient');
 const a=matrix.map((row,i)=>[...row.map((x,j)=>x/scales[j]),rhs[i]]);
 // Column-scaled Householder QR avoids squaring the spectral fit condition.
 for(let j=0;j<n;j++){
  const norm=Math.hypot(...a.slice(j).map(row=>row[j]));
  if(norm<1e-12)throw Error('Public observations are rank deficient');
  const alpha=a[j][j]>=0?-norm:norm;
  const v=a.slice(j).map(row=>row[j]);v[0]-=alpha;
  const beta=2/v.reduce((sum,x)=>sum+x*x,0);
  for(let k=j;k<=n;k++){
   const projection=beta*v.reduce((sum,x,i)=>sum+x*a[j+i][k],0);
   for(let i=0;i<v.length;i++)a[j+i][k]-=projection*v[i];
  }
 }
 const x=Array(n).fill(0);
 for(let i=n-1;i>=0;i--){
  x[i]=(a[i][n]-a[i].slice(i+1,n).reduce((sum,v,j)=>sum+v*x[i+1+j],0))/a[i][i];
 }
 return x.map((v,j)=>v/scales[j]);
}

function realRoots(d1,d2,d3) {
 const p=d2-d1*d1/3,q=-2*d1**3/27+d1*d2/3-d3;
 if(!(p<0))throw Error('Measured poles are not three distinct real modes');
 const r=2*Math.sqrt(-p/3),cosine=-q/(2*Math.sqrt(-((p/3)**3)));
 if(Math.abs(cosine)>1+1e-9)throw Error('Measured poles are not real');
 const angle=Math.acos(Math.max(-1,Math.min(1,cosine)))/3;
 return [0,1,2].map(k=>d1/3+r*Math.cos(angle-2*Math.PI*k/3)).sort((a,b)=>a-b);
}

function polynomial(coefficients,x) {
 return coefficients.reduceRight((sum,b)=>sum*x+b,0);
}

function identifyModes(coefficients) {
 const [d1,d2,d3,...b]=coefficients,poles=realRoots(d1,d2,d3);
 if(!(b[0]>0&&poles.every(a=>a>0)))throw Error('No passive measured poles');
 const cp=b[4]/d3,R=1/b[0];
 const modes=poles.map(a=>{
  const pole=-1/a,residue=polynomial(b,pole)/(d1+2*d2*pole+3*d3*pole*pole);
  return {a,residue,capacitance:-residue*a*a};
 });
 const winding=modes.filter(m=>m.residue>0),dielectric=modes.filter(m=>m.residue<0);
 if(!(cp>=0&&winding.length===1&&dielectric.length===2))
  throw Error('Public measurements do not select a unique passive winding');
 const result={L:winding[0].a*R,R,cpNF:cp*1e6,
  caNF:dielectric[0].capacitance*1e6,cbNF:dielectric[1].capacitance*1e6,
  tauMS:dielectric[0].a,slowTauMS:dielectric[1].a};
 return result;
}

function passiveSpectrum(data) {
 const rhs=data.flatMap(d=>[1000*d.y.re,1000*d.y.im]);
 const evaluate=logs=>{
  if(logs.some(x=>!Number.isFinite(x)||Math.abs(x)>18))return {error:Infinity};
  const [a,ta,tb]=logs.map(Math.exp);
  const matrix=data.flatMap(({v})=>{
   const wind=1+(v*a)**2,fast=1+(v*ta)**2,slow=1+(v*tb)**2;
   return [[1/wind,0,v*v*ta/fast,v*v*tb/slow],
    [-v*a/wind,v,v/fast,v/slow]];
  });
  let best={error:Infinity};
  // Nonnegative linear coefficients preserve the physical passive topology.
  for(let mask=1;mask<16;mask+=2){
   const columns=[0,1,2,3].filter(j=>mask&(1<<j));
   let reduced;
   try{reduced=leastSquares(matrix.map(row=>columns.map(j=>row[j])),rhs);}
   catch{continue;}
   if(reduced.some(x=>x<0))continue;
   const c=[0,0,0,0];columns.forEach((j,i)=>{c[j]=reduced[i];});
   const error=matrix.reduce((sum,row,i)=>sum+
    (row.reduce((y,v,j)=>y+v*c[j],0)-rhs[i])**2,0);
   if(error<best.error)best={error,c,a,ta,tb};
  }
  return best;
 };
 function minimize(start){
  const simplex=[start,...start.map((_,j)=>start.map((x,k)=>x+(j===k?.3:0)))]
   .map(x=>({x,fit:evaluate(x)}));
  for(let iteration=0;iteration<250;iteration++){
   simplex.sort((a,b)=>a.fit.error-b.fit.error);
   if(Math.max(...simplex.slice(1).map(s=>Math.hypot(...s.x.map((x,j)=>x-simplex[0].x[j]))))<1e-7)break;
   const centroid=start.map((_,j)=>(simplex[0].x[j]+simplex[1].x[j]+simplex[2].x[j])/3);
   const candidate=factor=>{
    const x=centroid.map((c,j)=>c+factor*(c-simplex[3].x[j]));
    return {x,fit:evaluate(x)};
   };
   const reflected=candidate(1);
   if(reflected.fit.error<simplex[0].fit.error){
    const expanded=candidate(2);
    simplex[3]=expanded.fit.error<reflected.fit.error?expanded:reflected;
   }else if(reflected.fit.error<simplex[2].fit.error)simplex[3]=reflected;
   else{
    const contracted=candidate(reflected.fit.error<simplex[3].fit.error?.5:-.5);
    if(contracted.fit.error<Math.min(reflected.fit.error,simplex[3].fit.error))simplex[3]=contracted;
    else for(let i=1;i<4;i++){
     const x=simplex[0].x.map((c,j)=>(c+simplex[i].x[j])/2);
     simplex[i]={x,fit:evaluate(x)};
    }
   }
  }
  return simplex.sort((a,b)=>a.fit.error-b.fit.error)[0].fit;
 }
 const low=1/Math.min(...data.map(d=>d.v)),high=1/Math.max(...data.map(d=>d.v));
 let best={error:Infinity};
 for(const a of [low,10*low,50*low])
  for(const ta of [high,low])
   for(const tb of [low,5*low,20*low]){
    const fit=minimize([a,ta,tb].map(Math.log));
    if(fit.error<best.error)best=fit;
   }
 if(!(best.c?.[0]>0))throw Error('No passive measured spectrum');
 const [G,cp,ca,cb]=best.c,R=1000/G;
 return {L:best.a*R,R,cpNF:cp*1000,caNF:ca*1000,cbNF:cb*1000,
  tauMS:best.ta,slowTauMS:best.tb,residual:Math.sqrt(best.error/(2*data.length))};
}

// All fitted quantities below come from raw standard-calibrated impedances.
// No model time constants, specimen parameters or instrument gains enter.
export function recoverMeasuredWinding(observations,resistanceOhm,capacitanceNF) {
 if(observations.length<4)throw Error('Public spectrum has too few independent readings');
 const rows=[],rhs=[];
 const data=observations.map(o=>{
  const capacitor=measuredImpedance({...o,sample:o.capacitor},resistanceOhm);
  const w=-1/(capacitanceNF*1e-9*capacitor.im);
  const sample=measuredImpedance(o,resistanceOhm);
  const y=divide(z(1),sample),v=w/1000;
  return {w,y,v,nominalHz:o.nominalHz};
 });
 for(const {v,y}of data){
  rows.push([-v*y.im,-v*v*y.re,v**3*y.im,-1,0,v*v,0,-(v**4)]);
  rhs.push(-y.re);
  rows.push([v*y.re,-v*v*y.im,-(v**3)*y.re,0,-v,0,v**3,0]);
  rhs.push(-y.im);
 }
 let coefficients,weights=data.map(d=>1/(1+d.v**3));
 for(let iteration=0;iteration<8;iteration++){
  coefficients=leastSquares(rows.map((row,i)=>row.map(v=>v*weights[i>>1])),
   rhs.map((v,i)=>v*weights[i>>1]));
  const [d1,d2,d3]=coefficients;
  weights=data.map(({v})=>1/Math.hypot(1-d2*v*v,d1*v-d3*v**3));
 }
 let fitted;
 try{fitted=identifyModes(coefficients);}
 catch{fitted=passiveSpectrum(data);}
 return {...fitted,frequenciesHz:data.map(d=>d.w/(2*Math.PI))};
}
