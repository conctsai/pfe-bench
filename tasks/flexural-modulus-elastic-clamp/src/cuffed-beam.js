// Free ends with INTERNAL elastic supports. SI Euler–Bernoulli transfer, not
// independent frequency shifts. The low suspension/rocking modes are retained.
import {propagate,bisect} from './beam-dynamics.js';
const rotationalNmRad=Object.freeze({left:350,right:900});
const neckLengthMM=12,neckShearPa=79e9;
export const CUFF = Object.freeze({rotationalNmRad,threadNM:1200,
 releaseMM:4,neckLengthMM,neckShearPa,
 // Fixed unequal cartridges, independent of specimen construction or target.
 // Two round torsion necks in parallel per cartridge: K = 2 G J / ell.
 neckDiameterMM:Object.freeze(Object.fromEntries(Object.entries(rotationalNmRad).map(([side,K])=>
  [side,1000*(K*32*(neckLengthMM/1000)/(2*neckShearPa*Math.PI))**.25])))});

export function cuffTransfer(v,u,beta,supports) {
 let x=0,q=v.slice();
 for(const s of supports) {
  if(u<s.u) break;
  q=propagate(q,s.u-x,beta);x=s.u;
  // w and slope continuous. Spring couple and force give moment/shear jumps.
  q[2]+=s.rotation*q[1];q[3]-=s.translation*q[0];
 }
 return propagate(q,u-x,beta);
}
export function cuffedModes(specimen,E,leftMM,rightMM,locks,count=5) {
 const L=specimen.lengthMM/1000,m=specimen.massG/1000;
 const I=specimen.widthMM/1000*(specimen.thicknessMM/1000)**3/12,EI=E*1e9*I;
 const supports=[['left',leftMM],['right',rightMM]].map(([id,x])=>({u:x/specimen.lengthMM,
  translation:CUFF.threadNM*L**3/EI,rotation:locks[id]?CUFF.rotationalNmRad[id]*L/EI:0}));
 const cols=b=>[cuffTransfer([1,0,0,0],1,b,supports),cuffTransfer([0,1,0,0],1,b,supports)];
 const det=b=>{const [p,q]=cols(b);return (p[2]*q[3]-q[2]*p[3])/
  (Math.hypot(p[2],p[3])*Math.hypot(q[2],q[3]));};
 const roots=[];let a=.0001,fa=det(a);
 for(let b=.015;b<16 && roots.length<count;b+=.015) {
  const fb=det(b);if(fa*fb<0) roots.push(bisect(det,a,b));a=b;fa=fb;
 }
 if(roots.length!==count) throw Error('Cuffed beam eigenvalues not bracketed');
 return roots.map(beta=>{
  const [p,q]=cols(beta),row=Math.abs(p[2])+Math.abs(q[2])>Math.abs(p[3])+Math.abs(q[3])?2:3;
  const v=[q[row],-p[row],0,0],norm=Math.max(...Array.from({length:129},(_,j)=>
   Math.abs(cuffTransfer(v,j/128,beta,supports)[0])));
  const vector=u=>cuffTransfer(v,u,beta,supports).map(x=>x/norm),shape=u=>vector(u)[0];
  // Piecewise Simpson integration respects the internal discontinuities.
  let mass=0;const ends=[0,...supports.map(s=>s.u),1];
  for(let j=1;j<ends.length;j++) {
   const lo=ends[j-1],hi=ends[j],n=160;let s=shape(lo)**2+shape(hi)**2;
   for(let i=1;i<n;i++) s+=(i%2?4:2)*shape(lo+(hi-lo)*i/n)**2;
   mass+=m*s*(hi-lo)/(3*n);
  }
  return {beta,omega:beta**2*Math.sqrt(EI/(m*L**3)),modalMass:mass,shape,vector};
 });
}
const cache=new WeakMap();
export function cuffedResponse(specimen,E,damping,setup) {
 const key=[E,setup.leftMM,setup.rightMM,setup.supportLocks.left,setup.supportLocks.right].join('/');
 let entry=cache.get(specimen);
 if(entry?.key!==key) {
  entry={key,modes:cuffedModes(specimen,E,setup.leftMM,setup.rightMM,setup.supportLocks)};
  cache.set(specimen,entry);
 }
 const driveU=setup.excitation==='centre'?.5:.08,omega=2*Math.PI*setup.frequencyHz;
 const force=setup.power&&!setup.measuring?.001*setup.drive*Math.exp(-(setup.gapMM-1)/2):0;
 const modes=entry.modes.map(mode=>{
  // Classical small modal viscous loss. The constraints are in the eigenproblem,
  // not hidden frequency offsets; this branch has no weak-support approximation.
  const a=mode.omega**2-omega**2,b=2*damping*mode.omega*omega;
  const gain=force*mode.shape(driveU)/mode.modalMass;
  return {re:gain*a/(a*a+b*b),im:-gain*b/(a*a+b*b),tau:1/(damping*mode.omega),shape:mode.shape};
 });
 return {modes,re:modes.reduce((s,v)=>s+v.re*v.shape(.92),0),
  im:modes.reduce((s,v)=>s+v.im*v.shape(.92),0)};
}
