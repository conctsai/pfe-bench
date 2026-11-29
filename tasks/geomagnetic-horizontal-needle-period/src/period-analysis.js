function solve(M) {
 const n=M.length;
 for(let i=0;i<n;i++){
  let z=i;for(let j=i+1;j<n;j++)if(Math.abs(M[j][i])>Math.abs(M[z][i]))z=j;
  [M[i],M[z]]=[M[z],M[i]];
  if(Math.abs(M[i][i])<1e-14)throw Error('Unidentifiable measured conditions');
  const v=M[i][i];for(let j=i;j<=n;j++)M[i][j]/=v;
  for(let z=0;z<n;z++)if(z!==i){const v=M[z][i];for(let j=i;j<=n;j++)M[z][j]-=v*M[i][j];}
 }
 return M.map(r=>r[n]);
}
function linear(A,b) {
 const n=A[0].length;
 return solve(Array.from({length:n},(_,i)=>Array.from({length:n+1},(_,j)=>
  j===n?A.reduce((s,a,z)=>s+a[i]*b[z],0):A.reduce((s,a)=>s+a[i]*a[j],0))));
}
export function calibrateOptics(points) {
 return linear(points.map(p=>{const u=Math.tan(p.angleDeg*Math.PI/90);return [1,u,u**3];}),points.map(p=>p.voltageV));
}
export function opticalAngle(voltageV,[zero,gain,cubic]) {
 let u=(voltageV-zero)/gain;
 for(let i=0;i<20;i++)u-=(zero+gain*u+cubic*u**3-voltageV)/(gain+3*cubic*u*u);
 return Math.atan(u)*90/Math.PI;
}
function initialLinear(rows) {
 const A=[],b=[],rad=d=>d*Math.PI/180;
 for(const r of rows) {
  const p=rad(r.azimuthDeg),t=rad(r.angleDeg),I=r.currentA*r.coilConstantUT;
  const twist=t-rad(r.anchorDeg),cubic=.35;
  const cp=Math.cos(p),sp=Math.sin(p),ct=Math.cos(t),st=Math.sin(t);
  A.push([cp*ct-sp*st,-sp*ct-cp*st,I*ct,-I*st,-twist-cubic*twist**3]);b.push(0);
  A.push([cp*st+sp*ct,-sp*st+cp*ct,I*st,I*ct,1+3*cubic*twist**2]);b.push((2*Math.PI/r.periodS)**2);
 }
 return linear(A,b);
}
// Author-side calculation, not an instrument feature. The eight fitted
// coefficients use only equilibrium, period, decrement and temperature reads.
export function reduceVectorPeriods(rows) {
 const rad=d=>d*Math.PI/180,dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
 const evaluate=p=>{
  const residual=[],jacobian=[];
  for(const r of rows){
   const phi=rad(r.azimuthDeg),theta=rad(r.angleDeg),q=theta-rad(r.anchorDeg),J=r.currentA*r.coilConstantUT;
   const cp=Math.cos(phi),sp=Math.sin(phi),ct=Math.cos(theta),st=Math.sin(theta);
   const da=[cp*st+sp*ct,-sp*st+cp*ct,J*st,J*ct],db=[cp*ct-sp*st,-sp*ct-cp*st,J*ct,-J*st];
   const a=dot(da,p),b=dot(db,p),temp=r.headTemperatureC-20,z=p[6]+p[7]*temp;
   const curvature=(2*Math.PI/r.periodS)**2+(r.decayPerS??0)**2;
   residual.push(5*((1+z*a)*b-p[4]*q-p[5]*q**3),
    a+z*(a*a-b*b)+p[4]+3*p[5]*q*q-curvature);
   jacobian.push([...da.map((x,i)=>5*((1+z*a)*db[i]+z*b*x)),-5*q,-5*q**3,5*a*b,5*temp*a*b],
    [...da.map((x,i)=>(1+2*z*a)*x-2*z*b*db[i]),1,3*q*q,a*a-b*b,temp*(a*a-b*b)]);
  }
  return {residual,jacobian,cost:dot(residual,residual)};
 };
 const first=initialLinear(rows),w=Math.max(.001,Math.abs(first[4]));
 let p=[...first.slice(0,4),w,.35*w,0,0],lambda=.001;
 for(let it=0;it<180;it++){
  const e=evaluate(p),n=p.length;
  const scale=p.map((_,i)=>1/Math.max(1e-8,Math.hypot(...e.jacobian.map(a=>a[i]))));
  const A=e.jacobian.map(a=>a.map((v,i)=>v*scale[i]));
  const M=Array.from({length:n},(_,i)=>Array.from({length:n+1},(_,j)=>j===n?
   -A.reduce((s,a,k)=>s+a[i]*e.residual[k],0):A.reduce((s,a)=>s+a[i]*a[j],0)+(i===j?lambda:0)));
  const step=solve(M).map((x,i)=>x*scale[i]),next=p.map((x,i)=>x+step[i]);
  const positive=next[4]>=0&&next[5]>=0&&rows.every(r=>next[6]+next[7]*(r.headTemperatureC-20)>=0);
  if(positive&&evaluate(next).cost<e.cost){
   p=next;lambda=Math.max(1e-10,lambda/3);
   if(Math.hypot(...step)<1e-10)break;
  }else lambda=Math.min(1e12,lambda*8);
 }
 const [x,y,u,v]=p;
 return {fieldUT:Math.hypot(x,y)/Math.hypot(u,v),coilSkewDeg:Math.atan2(u,v)*180/Math.PI,
  coefficients:p,residual:evaluate(p).cost};
}
