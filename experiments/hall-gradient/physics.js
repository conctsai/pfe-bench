import {COIL,CENTER,MU0} from '../hall/physics.js';

const GAUSS=[
 [-.906179845938664,.236926885056189],[-.538469310105683,.478628670499366],
 [0,.568888888888889],[.538469310105683,.478628670499366],[.906179845938664,.236926885056189]
];

// On-axis integration of the closed-form circular filament, independent of
// the probe renderer's polygonal quadrature and active Hall-area averaging.
export function axialField(z,lowerTurns,upperTurns,current){
 let B=0,G=0;
 for(const [side,ampereTurns] of [[-1,lowerTurns*current],[1,-upperTurns*current]]){
  for(const [r,wr] of GAUSS)for(const [d,wd] of GAUSS){
   const radius=(COIL.inner+(r+1)*(COIL.outer-COIL.inner)/2)/1000;
   const axial=(z-CENTER[2]-side*COIL.separation/2-d*COIL.depth/2)/1000;
   const a=radius*radius+axial*axial;
   const b=MU0*ampereTurns*wr*wd*radius*radius/(8*a**1.5);
   B+=b;
   G-=3*b*axial/a;
  }
 }
 return {B,G};
}

export function bisectZero(read,lo,hi){
 if(read(lo)*read(hi)>0)throw Error('Scan does not bracket a zero');
 const ascending=read(lo)<read(hi);
 for(let i=0;i<48;i++){
  const mid=(lo+hi)/2;
  if((read(mid)<0)===ascending)lo=mid;else hi=mid;
 }
 return (lo+hi)/2;
}

export function targetGradient(lowerTurns,upperTurns,current){
 const at=z=>axialField(z,lowerTurns,upperTurns,current);
 const z0=bisectZero(z=>at(z).B,145,175);
 return {z0,G:at(z0).G};
}

function solveNormalMatrix(A){
 for(let col=0;col<4;col++){
  let pivot=col;
  for(let row=col+1;row<4;row++)if(Math.abs(A[row][col])>Math.abs(A[pivot][col]))pivot=row;
  [A[col],A[pivot]]=[A[pivot],A[col]];
  const scale=A[col][col];
  if(Math.abs(scale)<1e-10)throw Error('Too few independent heights');
  for(let i=col;i<=4;i++)A[col][i]/=scale;
  for(let row=0;row<4;row++){
   if(row===col)continue;
   const f=A[row][col];
   for(let i=col;i<=4;i++)A[row][i]-=f*A[col][i];
  }
 }
 return A.map(row=>row[4]);
}

export function fitGradient(rows){
 if(rows.length<4)throw Error('Insufficient field measurements');
 const heights=rows.map(row=>row.z);
 const lo=Math.min(...heights),hi=Math.max(...heights),mid=(lo+hi)/2,span=(hi-lo)/2;
 if(span<.1)throw Error('Insufficient scan range');
 const A=Array.from({length:4},()=>Array(5).fill(0));
 for(const {z,B} of rows){
  const u=(z-mid)/span;
  for(let i=0;i<4;i++){
   for(let j=0;j<4;j++)A[i][j]+=u**(i+j);
   A[i][4]+=B*u**i;
  }
 }
 const [a,b,c,d]=solveNormalMatrix(A);
 const field=u=>a+u*(b+u*(c+u*d));
 const root=bisectZero(field,-1,1);
 return {z0:mid+root*span,G:(b+2*c*root+3*d*root**2)*1000/span};
}

export function reversibleField(readings,calibration,targetCurrent=1.5){
 if(readings.length!==4)throw Error('Four polarity readings are required');
 return readings.reduce((sum,{V,I,Im,sign})=>{
  if(!Number.isFinite(V)||!(I>0&&Im>0))throw Error('Invalid Hall reading');
  return sum+sign*V/(I*calibration)*(targetCurrent/Im);
 },0)/4;
}
