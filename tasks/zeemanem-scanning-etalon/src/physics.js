import {C,AIR,magneticField,scopeImage as opticalImage,peakPositions,reading} from '../zeeman/physics.js';
export {C,AIR,magneticField,peakPositions,reading};
export const LAMBDA=546.075e-9,NATIVE=1536,Q=1.602176634e-19,HALL_I=.001,HALL_T=.0001,REAL_EM=1.75882000838e11;
export function lande(L,S,J){return J===0?0:1+(J*(J+1)+S*(S+1)-L*(L+1))/(2*J*(J+1));}
const fac=n=>{if(n<0||!Number.isInteger(n))return 0;let f=1;for(let i=2;i<=n;i++)f*=i;return f;};
// Racah finite factorial sum, with integer angular momenta used by these terms.
export function wigner3j(j1,j2,j3,m1,m2,m3){if([j1,j2,j3,m1,m2,m3].some(x=>!Number.isInteger(x)))throw Error('Integer angular momenta required');if(m1+m2+m3!==0||Math.abs(m1)>j1||Math.abs(m2)>j2||Math.abs(m3)>j3||j3>j1+j2||j3<Math.abs(j1-j2))return 0;
 const delta=fac(j1+j2-j3)*fac(j1-j2+j3)*fac(-j1+j2+j3)/fac(j1+j2+j3+1),pref=(-1)**(j1-j2-m3)*Math.sqrt(delta*fac(j1+m1)*fac(j1-m1)*fac(j2+m2)*fac(j2-m2)*fac(j3+m3)*fac(j3-m3));let sum=0;
 for(let z=0;z<=j1+j2+j3;z++){const terms=[z,j1+j2-j3-z,j1-m1-z,j2+m2-z,j3-j2+m1+z,j3-j1-m2+z];if(terms.some(x=>x<0))continue;sum+=(-1)**z/terms.reduce((a,x)=>a*fac(x),1);}return pref*sum;
}
export function transitions(){const out=[],gu=lande(0,1,1),gl=lande(1,1,2);for(let upper=-1;upper<=1;upper++)for(let lower=-2;lower<=2;lower++){const q=upper-lower;if(Math.abs(q)>1)continue;const strength=3*wigner3j(2,1,1,lower,q,-upper)**2;out.push({upper,lower,q,gu,gl,shift:gu*upper-gl*lower,strength});}return out;}
const allowed=transitions();
export function spectrum(s){const B=magneticField(s),nu0=C/(AIR*LAMBDA);return allowed.map(t=>({...t,frequency:nu0+s.em/(4*Math.PI)*B*t.shift}));}
export function scopeImage(s,n=NATIVE){return opticalImage(s,n,{wavelength:LAMBDA,components:spectrum(s),psf:.006,profileSteps:262144});}
export function hallSensitivity(s){return 1000*HALL_I/(Q*s.hallDensity*HALL_T);}
export function hallVoltage(s){return hallSensitivity(s)*magneticField(s)+s.hallOffset;}
export function hallReading(s){return Math.round(hallVoltage(s)*1000)/1000;}
export function tripletPlan(image){const n=image.width,{peaks}=peakPositions(image),right=peaks.filter(x=>x>n/2+25),r=right.map(p=>(p+.5-n/2)*image.fov/n),candidates=[];
 for(let i=0;i<r.length-3;i++){const a=r[i+1]**2-r[i]**2,b=r[i+2]**2-r[i+1]**2,c=r[i+3]**2-r[i+2]**2;if(Math.abs(a-b)<(a+b)*.2&&a<c*.65&&r[i]>2.2&&r[i+3]<8.8)candidates.push(i);}
 if(!candidates.length)throw Error('Resolved pi triplets are required; inspect the actual polarization and optical alignment');
 const i=candidates[0],positive=[right[i],right[i+2],right[i+3]],left=positive.map(x=>peaks.filter(p=>p<n/2-5).reduce((a,b)=>Math.abs(a-(n-1-x))<Math.abs(b-(n-1-x))?a:b));return {offsets:[left[2],left[1],left[0],...positive].map(p=>(p+.5-n/2)*image.fov/n),tripletIndex:i};
}
