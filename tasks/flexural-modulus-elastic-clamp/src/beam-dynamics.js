// Euler–Bernoulli continua, SI units. No display or scoring code in this module.
export const G0 = 9.80665;
export const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
export const quant = (x,q) => Math.round(x/q)*q;
export function beamSection(s,round=false) {
 const L=s.lengthMM/1000,m=s.massG/1000;
 const b=(round?s.diameterMM:s.widthMM)/1000;
 const h=(round?s.diameterMM:s.thicknessMM)/1000;
 return {L,m,I:round?Math.PI*b**4/64:b*h**3/12,area:round?Math.PI*b*b/4:b*h};
}

// Exact transfer of [w, dw/du, d²w/du², d³w/du³], u=x/L.
export function propagate(v,u,beta) {
 const z=u*beta,B=beta**4;
 const c0=(Math.cosh(z)+Math.cos(z))/2;
 const c1=(Math.sinh(z)+Math.sin(z))/(2*beta);
 const c2=(Math.cosh(z)-Math.cos(z))/(2*beta**2);
 const c3=(Math.sinh(z)-Math.sin(z))/(2*beta**3);
 return [c0*v[0]+c1*v[1]+c2*v[2]+c3*v[3],
  B*c3*v[0]+c0*v[1]+c1*v[2]+c2*v[3],
  B*c2*v[0]+B*c3*v[1]+c0*v[2]+c1*v[3],
  B*c1*v[0]+B*c2*v[1]+B*c3*v[2]+c0*v[3]];
}
export function bisect(f,a,b) {
 let fa=f(a);
 if(fa*f(b)>0) throw Error('Eigenvalue is not bracketed');
 for(let j=0;j<64;j++) {
  const c=(a+b)/2,fc=f(c);
  if(fa*fc>0) {a=c;fa=fc;} else b=c;
 }
 return (a+b)/2;
}
function roots(f,n=3) {
 const out=[];
 let a=.0001,fa=f(a);
 for(let b=.02;b<13 && out.length<n;b+=.02) {
  const fb=f(b);
  if(fa*fb<0) out.push(bisect(f,a,b));
  a=b;fa=fb;
 }
 if(out.length!==n) throw Error('Missing bending modes');
 return out;
}
function integral(f,a=0,b=1,n=400) {
 let s=f(a)+f(b);
 for(let i=1;i<n;i++) s+=(i%2?4:2)*f(a+(b-a)*i/n);
 return s*(b-a)/(3*n);
}

// Rotation guided at u=0, translation restrained by a calibrated spring k.
// w'(0)=0, EI/L³ w'''(0)=-(k-M0 omega²) w(0); w''(1)=w'''(1)=0.
// M0 is the independently calibrated guide/shoe moving mass; default 0 for limits.
export function elasticCharacteristic(beta,alpha) {
 return alpha*(1+Math.cosh(beta)*Math.cos(beta))
  -beta**3*(Math.sinh(beta)*Math.cos(beta)+Math.cosh(beta)*Math.sin(beta));
}
export function elasticModes(s,E,k,count=3,movingMassG=0) {
 const {L,m,I}=beamSection(s),EI=E*1e9*I,alpha=k*L**3/EI,mu0=movingMassG/1000/m;
 return roots(b=>elasticCharacteristic(b,alpha-mu0*b**4),count).map(beta=>{
  const effective=alpha-mu0*beta**4;
  const p=propagate([1,0,0,-effective],1,beta),c=propagate([0,0,1,0],1,beta);
  const initial=[1,0,-p[2]/c[2],-effective];
  const tip=propagate(initial,1,beta)[0];
  const vector=u=>propagate(initial,u,beta).map(x=>x/tip);
  const shape=u=>vector(u)[0];
  return {beta,omega:beta**2*Math.sqrt(EI/(m*L**3)),
   modalMass:m*integral(u=>shape(u)**2)+movingMassG/1000*shape(0)**2,shape,vector};
 });
}

// A point mass at a; w,w',w'' continuous, w''' jumps by (M/m) beta^4 w.
export function loadedTransfer(v,u,beta,mu,a) {
 if(u<a) return propagate(v,u,beta);
 const p=propagate(v,a,beta);p[3]+=mu*beta**4*p[0];
 return propagate(p,u-a,beta);
}
export function loadedCharacteristic(beta,mu,a,rootFlexibility=0) {
 const p=loadedTransfer([0,rootFlexibility,1,0],1,beta,mu,a);
 const q=loadedTransfer([0,0,0,1],1,beta,mu,a);
 return p[2]*q[3]-p[3]*q[2];
}
export function loadedModes(s,E,massG,positionMM,count=3,rootStiffness=Infinity) {
 const {L,m,I}=beamSection(s,true),mu=massG/1000/m,a=positionMM/1000/L;
 const EI=E*1e9*I,flex=EI/(rootStiffness*L);
 // Translation fixed; EI w''(0) = K w'(0). flex=0 is exactly the old root.
 return roots(b=>loadedCharacteristic(b,mu,a,flex),count).map(beta=>{
  const p=loadedTransfer([0,flex,1,0],1,beta,mu,a);
  const q=loadedTransfer([0,0,0,1],1,beta,mu,a);
  const initial=[0,flex,1,-p[2]/q[2]];
  const tip=loadedTransfer(initial,1,beta,mu,a)[0];
  const vector=u=>loadedTransfer(initial,u,beta,mu,a).map(v=>v/tip);
  const shape=u=>vector(u)[0];
  const modalMass=m*(integral(u=>shape(u)**2,0,a)+integral(u=>shape(u)**2,a,1))
   +massG/1000*shape(a)**2;
  return {beta,omega:beta**2*Math.sqrt(EI/(m*L**3)),modalMass,shape,vector};
 });
}

// Exact damped oscillator advance. q is metres, v is m/s, acceleration is m/s².
export function freeStep(q,v,omega,zeta,dt) {
 const d=zeta*omega,w=omega*Math.sqrt(1-zeta*zeta),r=Math.exp(-d*dt);
 const c=Math.cos(w*dt),s=Math.sin(w*dt),B=(v+d*q)/w;
 return {q:r*(q*c+B*s),v:r*((B*w-d*q)*c-(q*w+d*B)*s)};
}
export function forcedStep(q,v,omega,zeta,accel,driveOmega,phase,dt) {
 if(!accel) return freeStep(q,v,omega,zeta,dt);
 const a=omega*omega-driveOmega*driveOmega,b=2*zeta*omega*driveOmega;
 const re=accel*a/(a*a+b*b),im=-accel*b/(a*a+b*b);
 const particular=t=>({q:re*Math.cos(t)-im*Math.sin(t),
  v:-driveOmega*(re*Math.sin(t)+im*Math.cos(t))});
 const start=particular(phase),end=particular(phase+driveOmega*dt);
 const h=freeStep(q-start.q,v-start.v,omega,zeta,dt);
 return {q:end.q+h.q,v:end.v+h.v};
}
export function staticSag(s,E,k=Infinity,massG=0,positionMM=0,rootStiffness=Infinity) {
 const round=Object.hasOwn(s,'diameterMM');
 const {L,m,I}=beamSection(s,round),EI=E*1e9*I,a=positionMM/1000,P=massG/1000*G0;
 return u=>{
  const x=u*L,uniform=m*G0/L*x*x*(6*L*L-4*L*x+x*x)/(24*EI);
  const point=x<=a?P*x*x*(3*a-x)/(6*EI):P*a*a*(3*x-a)/(6*EI);
  return -1000*((m*G0+P)/k+uniform+point+(m*G0*L/2+P*a)*x/rootStiffness);
 };
}

// Rectangular optical sheet: voltage equals the genuinely unoccluded fraction.
// The rod's projection along the optical y axis is [centre-radius,centre+radius].
export function photoVoltage(centreMM,radiusMM,lightHeightMM,sheetMM=.5) {
 const lo=lightHeightMM-sheetMM/2,hi=lightHeightMM+sheetMM/2;
 const covered=Math.max(0,Math.min(hi,centreMM+radiusMM)-Math.max(lo,centreMM-radiusMM));
 return 5*clamp(1-covered/sheetMM,0,1);
}

// Radix-2 FFT of acquired samples only, Hann window, zero padding is interpolation.
export function forceSpectrum(samples,fs,padding=4) {
 let n=1;while(n<samples.length*padding) n*=2;
 const re=new Float64Array(n),im=new Float64Array(n);
 const mean=samples.reduce((s,v)=>s+v,0)/samples.length;
 let windowSum=0;
 for(let i=0;i<samples.length;i++) {
  const w=.5-.5*Math.cos(2*Math.PI*i/(samples.length-1));
  re[i]=(samples[i]-mean)*w;windowSum+=w;
 }
 for(let i=1,j=0;i<n;i++) {
  let bit=n>>1;for(;j&bit;bit>>=1) j^=bit;j^=bit;
  if(i<j) {[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]];}
 }
 for(let size=2;size<=n;size*=2) {
  const angle=-2*Math.PI/size;
  for(let start=0;start<n;start+=size) for(let j=0;j<size/2;j++) {
   const c=Math.cos(j*angle),s=Math.sin(j*angle),a=start+j,b=a+size/2;
   const r=re[b]*c-im[b]*s,v=re[b]*s+im[b]*c;
   re[b]=re[a]-r;im[b]=im[a]-v;re[a]+=r;im[a]+=v;
  }
 }
 return {binHz:fs/n,magnitudes:Array.from({length:Math.floor(120*n/fs)+1},
  (_,i)=>2*Math.hypot(re[i],im[i])/windowSum)};
}
export function interpolate(values,index) {
 const i=clamp(Math.floor(index),0,values.length-1),j=Math.min(i+1,values.length-1);
 return values[i]+(values[j]-values[i])*clamp(index-i,0,1);
}
