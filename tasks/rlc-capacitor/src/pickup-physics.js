// Buffered input arms before differential subtraction. High-Z isolation leaves
// the series RLC intact. Each arm stores real continuous RC state, also during
// relay changes: 18/62/43 kohm with 1 nF. Fixed apparatus, no target RNG draws.
export const PICKUP_TAU=[29e-6,91e-6,67e-6];
// Coefficients of capacitor voltage v, series current i and source emf u.
// Board order INPUT -> coil -> C+ [capacitor X] C- -> Rs -> ground.
export function pickupInputs(link,circuit){
 const input=[0,-circuit.source,1],zero=[0,0,0];
 if(link==='REF')return [input,input,zero];
 if(link==='NEG')return [zero,zero,input];
 if(link==='CM')return [input,input,input];
 return [[0,circuit.sense,0],[1,(circuit.ESR??0)+circuit.sense,0],[0,circuit.sense,0]];
}

function expIntegral(lambda,beta,t){
 const z=lambda+beta,u=z*t,e=Math.exp(-beta*t);
 if(Math.abs(u)<1e-4)return beta*e*t*(1+u/2+u*u/6+u*u*u/24+u**4/120);
 return beta*(Math.exp(lambda*t)-e)/z;
}
function criticalMoment(alpha,beta,t){
 const z=beta-alpha,u=z*t,e=Math.exp(-beta*t);
 if(Math.abs(u)<1e-3)return beta*e*t*t*(.5+u/3+u*u/8+u*u*u/30+u**4/144);
 return beta*(Math.exp(-alpha*t)*(u-1)+e)/(z*z);
}
// Convolution of K*c(t)+H*b(t), where c,b are the damped RLC transition
// functions, with beta*exp(-beta*t). Divided differences keep coincident poles
// finite, including an exactly repeated real circuit/filter pole.
export function homogeneousPickup(L,C,R,t,K,H,tau){
 const alpha=R/(2*L),d=alpha*alpha-1/(L*C),beta=1/tau;
 if(Math.abs(d)<1e-9/(L*C))return K*expIntegral(-alpha,beta,t)+H*criticalMoment(alpha,beta,t);
 if(d>0){const q=Math.sqrt(d);return .5*((K+H/q)*expIntegral(-alpha+q,beta,t)+(K-H/q)*expIntegral(-alpha-q,beta,t));}
 const q=Math.sqrt(-d),z=beta-alpha,den=z*z+q*q,e=Math.exp(-alpha*t),eb=Math.exp(-beta*t),co=Math.cos(q*t),si=Math.sin(q*t);
 const ic=(e*(z*co+q*si)-z*eb)/den,ib=(e*(z*si/q-co)+eb)/den;
 return beta*(K*ic+H*ib);
}

export function samplePickups(seg,t,circuit){
 const p=seg.p,old=seg.pickups??[0,0,0],inputs=pickupInputs(seg.pickupLink,circuit);if(t===0)return [...old];
 const sine=p.power&&p.wave==='SINE',omega=2*Math.PI*p.f,phase=p.phase;
 let vr=0,vi=0,ir=0,ii=0,u0=0;
 if(sine){const x=omega*p.L-1/(omega*p.C),den=p.R*p.R+x*x;ir=p.amplitude*p.R/den;ii=-p.amplitude*x/den;vr=ii/(omega*p.C);vi=-ir/(omega*p.C);}
 else u0=p.power?seg.level:0;
 const co0=Math.cos(phase),si0=Math.sin(phase),cot=Math.cos(phase+omega*t),sit=Math.sin(phase+omega*t);
 const vp=sine?vr*co0-vi*si0:u0,ip=sine?ir*co0-ii*si0:0,dv=seg.state[0]-vp,di=seg.state[1]-ip,alpha=p.R/(2*p.L);
 return PICKUP_TAU.map((tau,ch)=>{
  const [av,ai,au]=inputs[ch];
  const K=av*dv+ai*di,H=av*(alpha*dv+di/p.C)+ai*(-dv/p.L-alpha*di);
  let z0,zt;
  if(sine){
   const qr=av*vr+ai*ir+au*p.amplitude,qi=av*vi+ai*ii,b=omega*tau,den=1+b*b,zr=(qr+b*qi)/den,zi=(qi-b*qr)/den;
   z0=zr*co0-zi*si0;zt=zr*cot-zi*sit;
  }else z0=zt=(av+au)*u0;
  return zt+Math.exp(-t/tau)*(old[ch]-z0)+homogeneousPickup(p.L,p.C,p.R,t,K,H,tau);
 });
}
