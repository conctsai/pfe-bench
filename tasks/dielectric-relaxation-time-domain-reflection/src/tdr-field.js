import {TDR} from './tdr-geometry.js';

// Finite-length, thin-wire electrostatic method of moments. Each axial panel
// has constant line charge. Its Coulomb potential is integrated analytically:
// integral dz / sqrt(rho^2+(z-z_obs)^2). Self potential is evaluated at the
// actual rod radius, not at a zero-radius singularity. Neutrality describes
// the differential signal/return port; head capacitance is a separate Cs.
// This is a quasi-static slender-rod approximation, not a full 3D mesh solve.
export function finiteRodField(lengthMm=TDR.rodLengthMm,panels=24) {
 const centers=TDR.rodXY,n=centers.length*panels,dz=lengthMm/panels;
 const points=centers.flatMap(([x,y])=>Array.from({length:panels},(_,j)=>[x,y,(j+.5)*dz]));
 const a=Array.from({length:n+1},()=>new Float64Array(n+2));
 for(let i=0;i<n;i++) {
  for(let j=0;j<n;j++) {
   const sameRod=Math.floor(i/panels)===Math.floor(j/panels);
   const rho=sameRod?TDR.rodRadiusMm:Math.hypot(points[i][0]-points[j][0],points[i][1]-points[j][1]);
   const z=points[j][2]-points[i][2];
   a[i][j]=Math.asinh((z+dz/2)/rho)-Math.asinh((z-dz/2)/rho);
  }
  a[i][n]=1;a[i][n+1]=i<panels?1:0;a[n][i]=1;
 }
 for(let k=0;k<=n;k++) {
  let pivot=k;for(let i=k+1;i<=n;i++) if(Math.abs(a[i][k])>Math.abs(a[pivot][k])) pivot=i;
  [a[k],a[pivot]]=[a[pivot],a[k]];
  if(Math.abs(a[k][k])<1e-15) throw Error('Degenerate finite rod model');
  for(let i=k+1;i<=n;i++) {
   const q=a[i][k]/a[k][k];
   for(let j=k+1;j<=n+1;j++) a[i][j]-=q*a[k][j];
  }
 }
 const charge=new Float64Array(n+1);
 for(let i=n;i>=0;i--) {
  let v=a[i][n+1];for(let j=i+1;j<=n;j++) v-=a[i][j]*charge[j];
  charge[i]=v/a[i][i];
 }
 const sums=centers.map((_,i)=>Array.from(charge.slice(i*panels,(i+1)*panels)).reduce((a,b)=>a+b,0)*4*Math.PI*TDR.epsilon0*dz*1e-3);
 const axialCharge=Array.from(charge.slice(0,panels)),total=axialCharge.reduce((a,b)=>a+b,0);
 return {capacitanceF:sums[0],rodChargesC:sums,axialWeights:axialCharge.map(q=>q/total)};
}
let value;
export function finiteRodVacuumF() {
 if(value===undefined) value=finiteRodField().capacitanceF;
 return value;
}
let weights;
// Layered slender-rod approximation: end fringing follows the finite-wire
// charge distribution, rather than a fictitious uniform electrical length.
export function wetFieldFraction(lengthMm) {
 if(!weights)weights=finiteRodField().axialWeights;
 const length=Math.max(0,Math.min(TDR.rodLengthMm,lengthMm)),dz=TDR.rodLengthMm/weights.length;
 return weights.reduce((sum,q,i)=>sum+q*Math.max(0,Math.min(1,length/dz-i)),0);
}
