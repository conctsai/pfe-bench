import {G} from '../string/physics.js';

export function inferFilament({length,mass,f1,f3}){
 const k1=Math.PI/length,k3=3*k1;
 const x1=k1*k1,x3=k3*k3;
 const z1=(2*Math.PI*f1)**2/x1,z3=(2*Math.PI*f3)**2/x3;
 const slope=(z3-z1)/(x3-x1),intercept=z1-slope*x1;
 if(!(slope>0&&intercept>0&&mass>0))throw Error('Invalid dispersion fit');
 const mu=mass*G/intercept;
 return {mu,B:mu*slope};
}

// For one driven mode, inverse squared amplitude is quadratic in f².
// The constant-to-quadratic coefficient ratio gives the undamped f⁴.
export function fitModeFrequency(rows){
 if(rows.length<5||rows.some(r=>!(r.frequency>0&&r.amplitude>.02)))
  throw Error('Insufficient optical resonance readings');
 const center=rows[Math.floor(rows.length/2)].frequency**2;
 const scale=Math.max(...rows.map(r=>Math.abs(r.frequency**2-center)));
 if(!(scale>0))throw Error('Degenerate frequency samples');
 const a=Array.from({length:3},()=>Array(4).fill(0));
 for(const {frequency,amplitude} of rows){
  const x=(frequency**2-center)/scale,y=1/amplitude**2;
  const b=[1,x,x*x],weight=1/y;
  for(let i=0;i<3;i++){
   for(let j=0;j<3;j++)a[i][j]+=weight*b[i]*b[j];
   a[i][3]+=weight*b[i]*y;
  }
 }
 for(let i=0;i<3;i++){
  let pivot=i;
  for(let j=i+1;j<3;j++)if(Math.abs(a[j][i])>Math.abs(a[pivot][i]))pivot=j;
  [a[i],a[pivot]]=[a[pivot],a[i]];
  const z=a[i][i];
  if(Math.abs(z)<1e-9)throw Error('Singular resonance fit');
  for(let j=i;j<4;j++)a[i][j]/=z;
  for(let k=0;k<3;k++){
   if(k===i)continue;
   const w=a[k][i];
   for(let j=i;j<4;j++)a[k][j]-=w*a[i][j];
  }
 }
 const [c,b,q]=a.map(row=>row[3]);
 const p=center/scale;
 const ratio=(c-b*p+q*p*p)/(q/(scale*scale));
 if(!(q>0&&ratio>0))throw Error('Unresolved resonance curvature');
 return Math.sqrt(Math.sqrt(ratio));
}
