// Inversion from measured, native analyser encoder / mW pairs only.
// Independent of the forward Jones implementation and private sample state.
const rad=d=>d*Math.PI/180,deg=r=>r*180/Math.PI;
const mod180=d=>((d%180)+180)%180;
const signed=d=>mod180(d+90)-90;
function solve(M,y){
 const a=M.map((r,i)=>[...r,y[i]]);
 for(let k=0;k<3;k++){
  let p=k;for(let j=k+1;j<3;j++)if(Math.abs(a[j][k])>Math.abs(a[p][k]))p=j;
  if(Math.abs(a[p][k])<1e-9)throw Error('Null scan needs independent analyser angles');
  [a[k],a[p]]=[a[p],a[k]];const pivot=a[k][k];
  for(let j=k;j<4;j++)a[k][j]/=pivot;
  for(let i=0;i<3;i++)if(i!==k){const f=a[i][k];for(let j=k;j<4;j++)a[i][j]-=f*a[k][j];}
 }
 return a.map(r=>r[3]);
}
export function fitNull(rows){
 if(rows.length<3)throw Error('Insufficient null readings');
 const X=rows.map(r=>{
  if(!Number.isFinite(r.power)||!Number.isFinite(r.angle)||r.overload)throw Error('Need unsaturated native readings');
  return [1,Math.cos(rad(2*r.angle)),Math.sin(rad(2*r.angle))];
 });
 const M=Array.from({length:3},()=>[0,0,0]),y=[0,0,0];
 X.forEach((r,k)=>{for(let i=0;i<3;i++){y[i]+=r[i]*rows[k].power;for(let j=0;j<3;j++)M[i][j]+=r[i]*r[j];}});
 const coefficients=solve(M,y),[mean,c2,s2]=coefficients,amplitude=Math.hypot(c2,s2);
 if(amplitude<1e-5)throw Error('No identifiable extinction angle');
 const nullAngle=mod180(deg(Math.atan2(s2,c2))/2+90);
 const residualRMS=Math.sqrt(X.reduce((v,x,k)=>v+(rows[k].power-x.reduce((s,t,j)=>s+t*coefficients[j],0))**2,0)/rows.length);
 return {nullAngle,mean,amplitude,minimum:mean-amplitude,maximum:mean+amplitude,residualRMS,coefficients};
}
export function inferCompensation(baseline,parallel,orthogonal,quarterWaveDegrees=90){
 const zero=fitNull(baseline),plus=fitNull(parallel),minus=fitNull(orthogonal);
 const shiftPlus=signed(plus.nullAngle-zero.nullAngle),shiftMinus=signed(minus.nullAngle-zero.nullAngle);
 const mirrorErrorDegrees=Math.abs(signed(shiftPlus+shiftMinus));
 // For a calibrated Q close to 90°, tan(2 beta)=sin(delta) sin(q)/cos(delta).
 // atan2 retains the branch lost by an intensity-visibility-only method.
 const recover=shift=>{
  const phi=rad(2*Math.abs(shift));
  return deg(Math.atan2(Math.sin(phi)/Math.sin(rad(quarterWaveDegrees)),Math.cos(phi)));
 };
 const deltaPlus=recover(shiftPlus),deltaMinus=recover(shiftMinus);
 const branchConsistent=mirrorErrorDegrees<1&&Math.sin(rad(2*shiftPlus))>-.02&&Math.sin(rad(2*shiftMinus))<.02;
 return {delta:(deltaPlus+deltaMinus)/2,deltaPlus,deltaMinus,shiftPlus,shiftMinus,
  mirrorErrorDegrees,branchConsistent,zero,plus,minus};
}
