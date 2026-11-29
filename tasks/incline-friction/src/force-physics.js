import {H} from './traction-geometry.js';
import {clamp} from './physics.js';

export function probeForceN(s) {
 if(!s.coupled)return 0;
 const f=H.force;
 return Math.max(0,f.k*(s.qMm-s.sMm-H.nose-f.restMm)/1000+f.c*(s.uMmS-s.vMmS)/1000);
}

// Driven Kelvin-Voigt link, in series with the load cell. The drive is a velocity
// servo with finite acceleration, NOT a force command. Contact obeys Coulomb friction.
// Integrate smooth pieces with RK4, bisect stick/slip, zero-speed and hard-stop events.
export function advanceForce(s,contact,seconds,maxStep=.0005) {
 const f=H.force,N=H.massKg*H.g;
 function piece(dt,slipping=false,depth=0) {
  if(dt<1e-12)return;
  if(depth>12)throw Error('Unresolved tow contact event');
  const target=s.driveOn&&!s.held?s.speedMmS:0;
  if(Math.abs(s.uMmS-target)<1e-8)s.uMmS=target;
  const x0=s.sMm,v0=s.vMmS,q0=s.qMm,u0=s.uMmS;
  const am=Math.sign(target-u0)*f.accelerationMmS2;
  const ramp=am===0?Infinity:Math.abs((target-u0)/am);
  if(ramp<dt-1e-12){piece(ramp,slipping,depth+1);piece(dt-ramp,false,depth+1);return;}
  const q=t=>q0+u0*t+.5*am*t*t, u=t=>u0+am*t;
  if(q(dt)>f.qMax+1e-10) {
   let lo=0,hi=dt;for(let i=0;i<36;i++){const t=(lo+hi)/2;if(q(t)<f.qMax)lo=t;else hi=t;}
   const hit=(lo+hi)/2;piece(hit,slipping,depth+1);
   s.qMm=f.qMax;s.uMmS=0;s.driveOn=false;s.driveStatus='END LIMIT';
   piece(dt-hit,false,depth+1);return;
  }
  const force=(t,x,v)=>s.coupled?Math.max(0,f.k*(q(t)-x-H.nose-f.restMm)/1000+f.c*(u(t)-v)/1000):0;
  const stationary=s.held||(x0>=H.max-1e-9&&v0>=0);
  const setMotor=t=>{s.qMm=q(t);s.uMmS=u(t);};
  if(stationary){s.vMmS=0;setMotor(dt);return;}
  if(Math.abs(v0)<1e-10&&!slipping) {
   const threshold=contact.mu_s*N;
   if(force(0,x0,0)<=threshold+1e-10) {
    if(force(dt,x0,0)<=threshold+1e-10){s.vMmS=0;setMotor(dt);return;}
    let lo=0,hi=dt;for(let i=0;i<34;i++){const t=(lo+hi)/2;if(force(t,x0,0)<=threshold)lo=t;else hi=t;}
    const onset=(lo+hi)/2;setMotor(onset);s.vMmS=0;
    piece(dt-onset,true,depth+1);return;
   }
  }
  const direction=Math.sign(v0)||1,friction=direction*contact.mu_k*N;
  const accel=(t,x,v)=>(force(t,x,v)-friction)/H.massKg*1000;
  function step(t) {
   const a=accel(0,x0,v0),vx=v0+a*t/2;
   const b=accel(t/2,x0+v0*t/2,vx),vy=v0+b*t/2;
   const c=accel(t/2,x0+vx*t/2,vy),vz=v0+c*t;
   const d=accel(t,x0+vy*t,vz);
   return {x:x0+t*(v0+2*vx+2*vy+vz)/6,v:v0+t*(a+2*b+2*c+d)/6};
  }
  const end=step(dt);
  let event=null,hit=dt;
  function locate(predicate,type) {
   let lo=0,hi=dt;for(let i=0;i<32;i++){const t=(lo+hi)/2;if(predicate(step(t),t))hi=t;else lo=t;}
   const t=(lo+hi)/2;if(t<hit){hit=t;event=type;}
  }
  if(v0!==0&&end.v*v0<0)locate(r=>r.v*v0<=0,'rest');
  if(end.x>H.max)locate(r=>r.x>=H.max,'right');
  if(end.x<H.min)locate(r=>r.x<=H.min,'left');
  if(s.coupled&&end.x>q(dt)-H.nose-f.minLengthMm)
   locate((r,t)=>r.x>=q(t)-H.nose-f.minLengthMm,'carriage');
  const r=event?step(hit):end;s.sMm=r.x;s.vMmS=r.v;setMotor(hit);
  if(event) {
   s.vMmS=0;
   if(event==='right')s.sMm=H.max;
   if(event==='left')s.sMm=H.min;
   if(event==='carriage'){s.sMm=s.qMm-H.nose-f.minLengthMm;s.uMmS=0;s.driveOn=false;s.driveStatus='CONTACT';}
   piece(dt-hit,false,depth+1);
  }
 }
 let left=seconds;
 while(left>1e-11) {
  const dt=Math.min(maxStep,left);piece(dt);
  if(s.coupled&&(probeForceN(s)>f.tripN||s.qMm-s.sMm-H.nose>f.maxLengthMm)) {
   s.qMm=Math.min(s.qMm,s.sMm+H.nose+f.maxLengthMm);
   s.uMmS=0;s.driveOn=false;s.driveStatus='OVERLOAD';
  }
  s.sMm=clamp(s.sMm,H.min,H.max);
  s.maxPenetration=Math.max(s.maxPenetration??0,H.min-s.sMm,s.sMm-H.max,0);
  left-=dt;
 }
}
