import {MU0,clamp,crossings} from './physics.js';
import {OPTICAL,ELECTRICAL} from './ballistic-geometry.js';

export const METER=Object.freeze({aperture:.05,currentQuantum:1e-5,
 fluxQuantum:1e-7,inputQuantum:1e-7,Rin:10000,Cf:1e-6,rail:5});
export const quantize=(v,q)=>{const n=Math.round(v/q)*q;return n===0?0:n;};
export function opticalSpot(theta,L,yaw){
 const psi=yaw*Math.PI/180;
 return L*Math.sin(2*theta)/Math.cos(2*theta+psi);
}
export function opticalAngle(x,L,yaw){
 const psi=yaw*Math.PI/180;
 return Math.atan2(x*Math.cos(psi),L+x*Math.sin(psi))/2;
}
export function mirrorStep(o,target,dt){
 if(o.cubic){
  const drive=target-o.zero,w=OPTICAL.omega,z=OPTICAL.damping;
  const f=([x,v])=>[v,w*w*(drive-x-o.cubic*x*x*x)-2*z*w*v];
  const y=[o.theta-o.zero,o.velocity],a=f(y),b=f(y.map((v,j)=>v+dt*a[j]/2));
  const c=f(y.map((v,j)=>v+dt*b[j]/2)),d=f(y.map((v,j)=>v+dt*c[j]));
  o.theta=o.zero+y[0]+dt*(a[0]+2*b[0]+2*c[0]+d[0])/6;
  o.velocity=y[1]+dt*(a[1]+2*b[1]+2*c[1]+d[1])/6;
  if(Math.abs(o.theta)>OPTICAL.thetaLimit){
   o.theta=clamp(o.theta,-OPTICAL.thetaLimit,OPTICAL.thetaLimit);
   if(o.velocity*o.theta>0)o.velocity=0;
  }
  return;
 }
 const w=OPTICAL.omega,z=OPTICAL.damping,wd=w*Math.sqrt(1-z*z);
 const e=Math.exp(-z*w*dt),a=o.theta-target,b=(o.velocity+z*w*a)/wd;
 const c=Math.cos(wd*dt),sn=Math.sin(wd*dt);
 o.theta=target+e*(a*c+b*sn);
 o.velocity=e*((-z*w*a+wd*b)*c+(-z*w*b-wd*a)*sn);
 if(Math.abs(o.theta)>OPTICAL.thetaLimit){
  o.theta=clamp(o.theta,-OPTICAL.thetaLimit,OPTICAL.thetaLimit);
  if(o.velocity*o.theta>0)o.velocity=0;
 }
}
export function mirrorEquilibrium(o,q){
 const drive=o.sensitivity*q;let x=drive;
 for(let j=0;j<40;j++)x-=(x+(o.cubic??0)*x*x*x-drive)/(1+3*(o.cubic??0)*x*x);
 return clamp(o.zero+x,-OPTICAL.thetaLimit,OPTICAL.thetaLimit);
}
// Finite-bandwidth electronic noise is independent of camera/action count.
// Bounded ADC errors are below one least-significant digit, not hidden drift.
function adcNoise(s,channel,amplitude){
 let n=(s.noiseSeed^Math.round(s.time/METER.aperture)^Math.imul(channel,0x45d9f3b))>>>0;
 n=Math.imul(n^(n>>>16),0x45d9f3b)>>>0;n=Math.imul(n^(n>>>16),0x45d9f3b)>>>0;
 return amplitude*(2*(n>>>0)/4294967295-1);
}

// Active fluxmeter: its state is capacitor charge expressed in input V s, not
// B and not the output of a passive RC low-pass. Faraday's integral is exact
// over every resolved relay event. No branch or scoring target is consulted.
export function dcMagneticStep(m,model,h1,dt){
 if(dt<=0)return;
 const h0=m.H,events=crossings(model,m.q,h0,h1);let previous=0;
 function segment(duration,h){
  if(duration>0)m.magnetization=m.target+(m.magnetization-m.target)*Math.exp(-duration/model.relaxation);
  m.H=h;m.B=MU0*h+m.magnetization;
 }
 for(const e of events){
  const fraction=(e.field-h0)/(h1-h0);
  segment(dt*(fraction-previous),e.field);
  m.target+=model.Bs*model.cells[e.id].weight*(e.target-m.q[e.id]);
  m.q[e.id]=e.target;previous=fraction;
 }
 segment(dt*(1-previous),h1);
}

// A four-quadrant transconductance servo follows a slew-limited command.
// Command ramp and first-order current-servo response are integrated exactly.
export function dcDriveStep(s,dt){
 const target=s.output?s.drive.gain*s.knobs.current+s.drive.zero:0,tau=s.coil.driverTau;
 const difference=target-s.command;
 const speed=s.output&&s.hold?0:Math.sign(difference)*s.knobs.slew;
 const rampTime=speed?Math.min(dt,Math.abs(difference/speed)):dt;
 function part(t,v){
  const c0=s.command,c1=c0+v*t;
  s.current=c1-v*tau+(s.current-c0+v*tau)*Math.exp(-t/tau);
  s.command=c1;
 }
 part(rampTime,speed);
 if(rampTime<dt){s.command=target;part(dt-rampTime,0);}
}

export function resetFlux(s){
 s.integrator.value=0;s.integrator.origin=0;s.integrator.signal=0;
 s.integrator.biasIntegral=0;s.integrator.lost=0;s.integrator.overload=false;
 s.integrator.resets++;s.integrator.resetAt=s.time;
 // No changes to primary current, relay states or sample magnetization.
}

function exposeSample(s){
 const a=s.aperture,dt=a.duration;
 if(dt<=0)return;
 s.meter={at:s.time-dt/2,currentA:quantize(a.current/dt,METER.currentQuantum),
  fluxVs:quantize(a.flux/dt,METER.fluxQuantum),inputV:quantize(a.input/dt,METER.inputQuantum),
  sourceV:quantize(a.voltage/dt,.001),overload:s.integrator.overload};
 const ref=s.reference==='SHUNT'?a.shunt/dt:s.reference==='RREF'?a.resistor/dt:s.reference==='ZERO'?0:
  s.reference==='REF+'?ELECTRICAL.referenceV:-ELECTRICAL.referenceV;
 s.meter.shuntV=quantize(s.electronics.gain*ref+s.electronics.zero+adcNoise(s,1,3e-6),1e-5);
 s.meter.temperatureC=quantize(s.shuntTemperature,.1);
 s.meter.spotMM=quantize(opticalSpot(s.optics.theta,s.knobs.distance,s.knobs.yaw)+adcNoise(s,2,.012),OPTICAL.spotQuantum);
 s.meter.inputV=quantize(a.input/dt+adcNoise(s,3,.035e-6),METER.inputQuantum);
 s.aperture={duration:0,current:0,flux:0,input:0,voltage:0,shunt:0,resistor:0};
}

export function evolveDC(s,model,inputOffsetV,seconds,maxStep=.002){
 if(!Number.isFinite(seconds)||seconds<0||seconds>3600)throw Error('Invalid DC time interval');
 if(!(maxStep>0))throw Error('Invalid integration step');
 let left=seconds;
 while(left>1e-11){
  const dt=Math.min(left,maxStep,METER.aperture-s.aperture.duration,s.pulse.remaining||Infinity);
  const i0=s.current,b0=s.magnet.B,q0=s.integrator.value;
  dcDriveStep(s,dt);
  const applied0=s.coil.N1*i0/s.coil.length,applied1=s.coil.N1*s.current/s.coil.length;
  // Eddy currents oppose changes of flux. A first-order magnetic diffusion
  // mode follows the LINEAR primary field within each resolved servo step.
  // The long-wait limit is the same quasistatic Preisach major loop.
  if(model.eddyTau>0){const slope=(applied1-applied0)/dt,tau=model.eddyTau;
   s.screenedH=applied1-slope*tau+(s.screenedH-applied0+slope*tau)*Math.exp(-dt/tau);
  }else s.screenedH=applied1;
  dcMagneticStep(s.magnet,model,s.screenedH,dt);
  const dB=s.magnet.B-b0,k=s.coil.N2*s.coil.area;
  const induced=k*dB,air=s.air.mutual*(s.current-i0); // actual winding flux linkages
  s.pickupEmf=-(induced+air)/dt;
  s.inducedIntegral+=induced;
  s.air.integral+=air;
  const pulse=s.pulse.remaining>0?s.pulse.sign*ELECTRICAL.pulseV*dt:0;
  s.pulse.remaining=Math.max(0,s.pulse.remaining-dt);
  const signal=s.polarity*(s.input==='COIL'?induced+air:s.input==='AIR'?air:0)+pulse;
  const bias=(inputOffsetV-s.knobs.trim*1e-6)*dt;
  const ideal=q0+signal+bias,rail=METER.rail*METER.Rin*METER.Cf;
  const q1=clamp(ideal,-rail,rail);
  s.integrator.value=q1;s.integrator.signal+=signal;s.integrator.biasIntegral+=bias;
  s.integrator.lost+=ideal-q1;
  if(Math.abs(ideal)>rail)s.integrator.overload=true;
  mirrorStep(s.optics,s.optics.zero+s.optics.sensitivity*(q0+q1)/2,dt);
  const iMean=(i0+s.current)/2,T=s.shuntTemperature;
  const resistance=s.coil.sense*(1+ELECTRICAL.shuntAlpha*(T-20));
  s.shuntTemperature=20+(T-20)*Math.exp(-ELECTRICAL.shuntConductance*dt/ELECTRICAL.shuntHeatCapacity)
   +iMean*iMean*resistance/ELECTRICAL.shuntConductance*(1-Math.exp(-ELECTRICAL.shuntConductance*dt/ELECTRICAL.shuntHeatCapacity));
  const Tr=s.referenceTemperature,Rr=ELECTRICAL.resistanceOhm*(1+ELECTRICAL.referenceAlpha*(Tr-20));
  const cool=Math.exp(-ELECTRICAL.referenceConductance*dt/ELECTRICAL.referenceHeatCapacity);
  s.referenceTemperature=20+(Tr-20)*cool+iMean*iMean*Rr/ELECTRICAL.referenceConductance*(1-cool);
  // Kirchhoff + Faraday: supply voltage includes winding resistance, the
  // current shunt, a 22 mH series choke, and the actual primary back-emf.
  s.sourceV=(s.coil.primaryResistance+s.air.resistance+resistance+Rr)*iMean
   +(s.coil.seriesInductance+s.air.inductance)*(s.current-i0)/dt+s.coil.N1*s.coil.area*dB/dt;
  s.physicsData.max_supply_voltage=Math.max(s.physicsData.max_supply_voltage,Math.abs(s.sourceV));
  s.physicsData.max_current_slew=Math.max(s.physicsData.max_current_slew,Math.abs(s.current-i0)/dt);
  s.physicsData.faraday_balance_error=Math.max(s.physicsData.faraday_balance_error,
   Math.abs(s.inducedIntegral-k*(s.magnet.B-s.initialB)));
  s.physicsData.air_balance_error=Math.max(s.physicsData.air_balance_error,
   Math.abs(s.air.integral-s.air.mutual*s.current));
  s.physicsData.integrator_balance_error=Math.max(s.physicsData.integrator_balance_error,
   Math.abs(q1-s.integrator.origin-s.integrator.signal-s.integrator.biasIntegral+s.integrator.lost));
  const a=s.aperture;a.duration+=dt;a.current+=(i0+s.current)/2*dt;
  a.shunt=(a.shunt??0)+iMean*resistance*dt;
  a.resistor=(a.resistor??0)+iMean*Rr*dt;
  a.flux+=(q0+q1)/2*dt;a.input+=signal+bias;a.voltage+=s.sourceV*dt;
  s.time+=dt;s.t=s.time;left-=dt;
  if(s.aperture.duration>=METER.aperture-1e-10)exposeSample(s);
 }
}
