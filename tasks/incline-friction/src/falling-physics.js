import {H} from './traction-geometry.js';
import {timeAt,clamp} from './physics.js';

// Positive x is toward the pulley, positive hanger travel is down. The string
// is light and inextensible while taut. Pulley inertia and bearing torque are
// retained, so the two tensions are NOT assumed equal during acceleration.
export function coupledForces(massG,vMmS,contact) {
 const M=H.massKg,m=massG/1000,R=H.falling.radiusMm/1000,I=H.falling.inertiaKgM2;
 const N=M*H.g,drive=m*H.g,drag=H.falling.bearingNm/R;
 const rest=Math.abs(vMmS)<1e-9;
 const sticking=rest&&drive<=contact.mu_s*N+drag;
 const sign=Math.sign(vMmS)||1;
 const a=sticking?0:(drive-sign*(contact.mu_k*N+drag))/(M+m+I/R**2);
 const friction=sticking?Math.max(0,drive-drag):sign*contact.mu_k*N;
 const sliderT=M*a+friction,hangerT=m*(H.g-a);
 return {a,sliderT,hangerT,sticking,
  tractionRatio:Math.max(sliderT,hangerT)/Math.max(1e-12,Math.min(sliderT,hangerT))};
}

function spinFree(s,dt) {
 const w=s.pulleyWRadS,a=-Math.sign(w)*H.falling.bearingNm/H.falling.inertiaKgM2;
 const t=a===0?dt:Math.min(dt,Math.abs(w/a));
 s.pulleyRad+=w*t+.5*a*t*t;s.pulleyWRadS=t<dt?0:w+a*t;
}

export function advanceFalling(s,contact,seconds) {
 if(s.held){s.vMmS=0;s.hangerVMmS=0;if(s.taut)s.pulleyWRadS=0;else spinFree(s,seconds);return;}
 let remaining=seconds;
 for(let iteration=0;remaining>1e-11;iteration++) {
  if(iteration>20)throw Error('Unresolved string/contact event');
  if(s.taut&&s.sMm>=H.falling.floorS-1e-9&&s.vMmS>=0){s.taut=false;s.hangerMm=H.falling.floorS;s.hangerVMmS=0;}
  const force=s.taut?coupledForces(s.hangerMassG,s.vMmS,contact):null;
  const a=force?force.a*1000:(Math.abs(s.vMmS)<1e-9?0:-Math.sign(s.vMmS)*contact.mu_k*H.g*1000);
  if(force) {
   if(force.sliderT<-1e-9||force.hangerT<-1e-9)throw Error('String would require compression');
   // The calibrated groove has sufficient traction throughout the public mass
   // and positive-release range. This is a physical validity check, not scoring.
   if(force.tractionRatio>Math.exp(H.falling.grooveFriction*H.falling.wrapRad)+1e-8)
    throw Error('Pulley no-slip bound exceeded');
   s.maxTractionRatio=Math.max(s.maxTractionRatio??1,force.tractionRatio);
  }
  if(Math.abs(s.vMmS)<1e-9&&(a===0||(s.sMm<=H.min+1e-9&&a<0)||(s.sMm>=H.max-1e-9&&a>0))) {
   s.vMmS=0;if(!s.taut)spinFree(s,remaining);break;
  }
  let dt=remaining,event='time';
  if(s.vMmS*a<0&&-s.vMmS/a<dt){dt=-s.vMmS/a;event='rest';}
  const direction=Math.sign(s.vMmS)||Math.sign(a);
  const endpoint=direction>0?(s.taut?H.falling.floorS:H.max):(s.taut?H.min:H.falling.floorS);
  const wall=timeAt(s.sMm,s.vMmS,a,endpoint,dt);
  if(wall!==null&&wall<=dt){dt=wall;event=s.taut?(direction>0?'floor':'top'):(direction>0?'rail':'retension');}
  const old=s.sMm,dx=s.vMmS*dt+.5*a*dt*dt;
  s.sMm+=dx;s.vMmS+=a*dt;
  if(s.taut){s.hangerMm=s.sMm;s.hangerVMmS=s.vMmS;s.pulleyRad+=dx/H.falling.radiusMm;s.pulleyWRadS=s.vMmS/H.falling.radiusMm;}
  else spinFree(s,dt);
  remaining-=dt;
  if(event==='rest'){s.vMmS=0;if(s.taut){s.hangerVMmS=0;s.pulleyWRadS=0;}}
  if(event==='floor') {
   s.sMm=H.falling.floorS;s.hangerMm=H.falling.floorS;s.hangerVMmS=0;s.taut=false;
   // The floor removes hanger kinetic energy only. A cord cannot push the
   // coasting slider or instantly stop the free encoder rotor once it is slack.
  }
  if(event==='top'||event==='rail') {
   s.sMm=endpoint;s.vMmS=0;
   if(s.taut){s.hangerMm=s.sMm;s.hangerVMmS=0;s.pulleyWRadS=0;}
  }
  if(event==='retension') {
   const M=H.massKg,m=s.hangerMassG/1000,R=H.falling.radiusMm/1000,I=H.falling.inertiaKgM2;
   const v=(M*s.vMmS/1000+I*s.pulleyWRadS/R)/(M+m+I/R**2);
   s.sMm=H.falling.floorS;s.vMmS=Math.min(0,v*1000);s.taut=true;
   s.hangerMm=s.sMm;s.hangerVMmS=s.vMmS;s.pulleyWRadS=s.vMmS/H.falling.radiusMm;
  }
  s.sMm=clamp(s.sMm,H.min,H.max);
  s.maxPenetration=Math.max(s.maxPenetration??0,H.min-s.sMm,s.sMm-H.max,s.hangerMm-H.falling.floorS,0);
  if(event==='time')break;
  if(dt<1e-12&&s.sMm===old&&event==='rest')break;
 }
}
