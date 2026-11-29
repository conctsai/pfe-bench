const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const SX=[[0,Math.SQRT1_2,0],[Math.SQRT1_2,0,Math.SQRT1_2],[0,Math.SQRT1_2,0]];
const SZ=[[1,0,0],[0,0,0],[0,0,-1]];
const SY=[[0,-Math.SQRT1_2,0],[Math.SQRT1_2,0,-Math.SQRT1_2],[0,Math.SQRT1_2,0]];

// Jacobi rotations preserve the eigenvectors needed for RF matrix elements.
export function symmetricEigen3(matrix) {
 const a=matrix.map(r=>[...r]),v=[[1,0,0],[0,1,0],[0,0,1]];
 for(let iteration=0;iteration<24;iteration++) {
  let p=0,q=1;
  for(const [i,j] of [[0,2],[1,2]]) if(Math.abs(a[i][j])>Math.abs(a[p][q])) {p=i;q=j;}
  if(Math.abs(a[p][q])<1e-13) break;
  const theta=.5*Math.atan2(2*a[p][q],a[q][q]-a[p][p]),c=Math.cos(theta),s=Math.sin(theta);
  const app=a[p][p],aqq=a[q][q],apq=a[p][q];
  a[p][p]=c*c*app-2*c*s*apq+s*s*aqq;
  a[q][q]=s*s*app+2*c*s*apq+c*c*aqq;
  a[p][q]=a[q][p]=0;
  for(let k=0;k<3;k++) {
   if(k!==p&&k!==q) {
    const x=a[k][p],y=a[k][q];
    a[k][p]=a[p][k]=c*x-s*y;a[k][q]=a[q][k]=s*x+c*y;
   }
   const x=v[k][p],y=v[k][q];v[k][p]=c*x-s*y;v[k][q]=s*x+c*y;
  }
 }
 return [0,1,2].map(i=>({energy:a[i][i],vector:v.map(r=>r[i])})).sort((a,b)=>a.energy-b.energy);
}

export function spinOneHamiltonian(omega,q,cosine) {
 const sine=Math.sqrt(Math.max(0,1-cosine*cosine));
 const axis=SX.map((r,i)=>r.map((v,j)=>sine*v+cosine*SZ[i][j]));
 return axis.map((r,i)=>r.map((_,j)=>
  -omega*SZ[i][j]+q*(dot(r,axis.map(v=>v[j]))-Number(i===j)*2/3)));
}

export function quadrupoleTransitions(gamma,field,q,axis,rf) {
 const magnitude=Math.hypot(...field),b=field.map(v=>v/magnitude),cosine=dot(axis,b);
 let x=axis.map((v,i)=>v-cosine*b[i]),norm=Math.hypot(...x);
 if(norm<1e-10) {x=cross(b,Math.abs(b[0])<.8?[1,0,0]:[0,1,0]);norm=Math.hypot(...x);}
 x=x.map(v=>v/norm);const y=cross(b,x);
 const rx=dot(rf,x),ry=dot(rf,y),rz=dot(rf,b);
 const levels=symmetricEigen3(spinOneHamiltonian(gamma*magnitude,q,cosine));
 const matrixElement=(a,m,c)=>dot(a,m.map(r=>dot(r,c)));
 const transitions=[];
 for(let i=0;i<3;i++) for(let j=i+1;j<3;j++) {
  const a=levels[i].vector,c=levels[j].vector;
  const real=rx*matrixElement(a,SX,c)+rz*matrixElement(a,SZ,c);
  const imaginary=ry*matrixElement(a,SY,c);
  transitions.push({frequency:levels[j].energy-levels[i].energy,
   coupling:Math.sqrt(2*(real*real+imaginary*imaginary))});
 }
 return transitions;
}
