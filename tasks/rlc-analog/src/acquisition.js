// Buffered low-frequency compensation network. The fixed RLC circuit sees
// the original high-impedance sensor; these components are AFTER that buffer.
// CH2: R1||C1 over R2||C2, followed by DC restoration gain ten.
// The state is 10*(Csum*vout - C1*vin)/C2, i.e. scaled real capacitor charge.
import {TAU,sinePart,transition} from './physics.js';
export const COMPENSATION={R1:9e6,R2:1e6,C2:175e-12,minPf:2.5,maxPf:30};
export function frontParameters(s){
 if(s.task!=='rlc'||s.instrument.kind!=='analog')return null;
 const {R1,R2,C2,minPf,maxPf}=COMPENSATION,C1=(minPf+(maxPf-minPf)*s.knobs.compensation)*1e-12,Csum=C1+C2;
 const gain=10*C1/Csum,tau=R1*R2/(R1+R2)*Csum;
 return {C1,C2,Csum,gain,tau,forcing:Csum/C2*(1-gain),point:s.switches.channel2,source:s.circuit.source,sense:s.circuit.sense,esr:s.circuit.ESR??0};
}
export function sensorInput(p,state,u){
 return p.point==='INPUT'?u-p.source*state[1]:p.point==='SENSE'?p.sense*state[1]:state[0]+p.esr*state[1];
}
function weightedState(p,front,t,delta){
 // (1/tau) integral exp(-(t-u)/tau) exp(A*u) delta du.
 const tau=front.tau,e=Math.exp(-t/tau),E=transition(p.L,p.C,p.R,t,p.G??0),G=p.G??0;
 const aa=1-tau*G/p.C,ab=tau/p.C,ba=-tau/p.L,bb=1-tau*p.R/p.L,det=aa*bb-ab*ba;
 if(Math.abs(det)>1e-6){
  const v=(bb*delta[0]-ab*delta[1])/det,i=(-ba*delta[0]+aa*delta[1])/det;
  return [(E[0]-e)*v+E[1]*i,E[2]*v+(E[3]-e)*i];
 }
 // Removable coincidence between the sensor pole and an overdamped circuit
 // pole. Evaluate the exponential divided difference without dividing by zero.
 const alpha=(p.R/p.L+G/p.C)/2,d=alpha*alpha-(1+p.R*G)/(p.L*p.C),beta=Math.sqrt(Math.max(0,d));
 const j=lambda=>{const z=(lambda+1/tau)*t;return Math.abs(z)<1e-4?e*t/tau*(1+z/2+z*z/6+z*z*z/24):(Math.exp(lambda*t)-e)/(1+tau*lambda);};
 let c,b;
 if(beta<1e-5*Math.max(alpha,1)){c=j(-alpha);b=e*t*t/(2*tau);}
 else{const a=j(-alpha+beta),z=j(-alpha-beta);c=(a+z)/2;b=(a-z)/(2*beta);}
 return [(c+(alpha-G/p.C)*b)*delta[0]+b/p.C*delta[1],-b/p.L*delta[0]+(c+(alpha-p.R/p.L)*b)*delta[1]];
}
export function sampleFrontEnd(seg,t,state){
 const f=seg.front;if(!f)return null;
 const dt=Math.max(0,t-seg.t),p=seg.p,w=TAU*p.f,phase=p.phase+w*dt;
 const u=p.power?(p.wave==='SINE'?p.amplitude*Math.cos(phase):seg.level):0,raw=sensorInput(f,state,u);
 let memory=seg.frontMemory??0;
 if(dt>0){
  const e=Math.exp(-dt/f.tau);let initial,partIntegral;
  if(p.power&&p.wave==='SINE'){
   initial=sinePart(p,0);
   const a=sensorInput(f,initial,p.amplitude*Math.cos(p.phase)),b=sensorInput(f,sinePart(p,1/(4*p.f)),p.amplitude*Math.cos(p.phase+Math.PI/2)),q=w*f.tau;
   partIntegral=((a-b*q)*(Math.cos(w*dt)-e)+(b+a*q)*Math.sin(w*dt))/(1+q*q);
  }else{
   const level=p.power?seg.level:0,G=p.G??0,vc=level/(1+p.R*G);initial=[vc,G*vc];
   partIntegral=sensorInput(f,initial,level)*(1-e);
  }
  const delta=[seg.state[0]-initial[0],seg.state[1]-initial[1]],v=weightedState(p,f,dt,delta);
  // The drive has no homogeneous part; only the RLC state contributes here.
  const transient=f.point==='INPUT'?-f.source*v[1]:f.point==='SENSE'?f.sense*v[1]:v[0]+f.esr*v[1];
  memory=e*memory+f.forcing*(partIntegral+transient);
 }
 return {memory,value:f.gain*raw+f.C2/f.Csum*memory,raw};
}
