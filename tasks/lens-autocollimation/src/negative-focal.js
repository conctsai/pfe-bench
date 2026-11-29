// Symmetric thick-lens correction from observable cursor positions and the
// stamped thickness/index. The hidden spherical radius does not enter.
export function negativeFocalLength(I,x,J,t=6,n=1.5){
 if(![I,x,J,t,n].every(Number.isFinite)||!(x<I&&I<J)||t<=0||n<=1)throw Error('Invalid focal readings');
 const q=I-x;
 let lo=q+t/2+1e-6,hi=1e6;
 function residual(F){
  const h=t/2-(t/n)/(1+Math.sqrt(1+t/(n*F)));
  const a=q+h,b=J-x-h;
  return a*F/(F-a)-b;
 }
 if(!(residual(lo)>0&&residual(hi)<0))throw Error('Unbracketed focal measurement');
 for(let i=0;i<60;i++){
  const middle=(lo+hi)/2;
  if(residual(middle)>0)lo=middle;else hi=middle;
 }
 return -(lo+hi)/2;
}

// Propagated ray positions are affine in screen position, so a valid, unclipped
// image's central second moment has a quadratic defocus curve.
export function focusFromImages(samples){
 if(samples.length<5)throw Error('Insufficient illuminated screen samples');
 const origin=samples.reduce((sum,row)=>sum+row.position,0)/samples.length;
 const span=Math.max(...samples.map(row=>Math.abs(row.position-origin)));
 const matrix=Array.from({length:3},()=>Array(4).fill(0));
 for(const row of samples){
  const x=(row.position-origin)/span,basis=[1,x,x*x];
  for(let i=0;i<3;i++){
   for(let j=0;j<3;j++)matrix[i][j]+=basis[i]*basis[j];
   matrix[i][3]+=basis[i]*row.secondMoment;
  }
 }
 for(let column=0;column<3;column++){
  const pivot=matrix[column][column];
  if(Math.abs(pivot)<1e-12)throw Error('Degenerate focus samples');
  for(let j=column;j<=3;j++)matrix[column][j]/=pivot;
  for(let row=0;row<3;row++){
   if(row===column)continue;
   const factor=matrix[row][column];
   for(let j=column;j<=3;j++)matrix[row][j]-=factor*matrix[column][j];
  }
 }
 const curvature=matrix[2][3],vertex=origin-span*matrix[1][3]/(2*curvature);
 if(!(curvature>0)||vertex<samples[0].position||vertex>samples.at(-1).position)throw Error('Focus outside observed bracket');
 return Math.round(vertex*10)/10;
}
