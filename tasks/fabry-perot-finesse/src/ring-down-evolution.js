import {RD} from './ring-down-geometry.js';
import {modeAt,propagate} from './ring-down-physics.js';
const mul=(a,b)=>[a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]];
const div=(a,b)=>{const d=b[0]*b[0]+b[1]*b[1];return [(a[0]*b[0]+a[1]*b[1])/d,(a[1]*b[0]-a[0]*b[1])/d];};

// Slow piezo motion and a MHz receiver form a stiff system. For intervals shorter
// than forty optical memory times integrate the changing detuning explicitly.
// For longer intervals use the controlled first-order adiabatic expansion
// A=C E + (d(C E)/dt)/lambda, V=Veq-tau_PD*dVeq/dt. Discarded initial memory is
// below exp(-40); remaining error is second order in optical/mechanical times.
// This avoids incorrectly making the optical signal lag a millisecond-sized
// mechanical integration step. Acquisition samples use this same propagator.
export function evolveOptics(initial,device,piezoStart,piezoTarget,command,seconds){
 if(seconds===0)return {...initial};
 if(piezoStart===piezoTarget)return propagate(initial,modeAt(device,piezoStart),command,seconds*1e6,device);
 const piezo=t=>piezoTarget+(piezoStart-piezoTarget)*Math.exp(-t/RD.tune.tauS);
 const endMode=modeAt(device,piezo(seconds));
 // Below 0.1 nV of actuator change the resulting optical error is far below
 // the 1 mV ADC. Keep the mechanical coordinate itself unrounded.
 if(Math.abs(piezo(seconds)-piezoStart)<1e-10)return propagate(initial,modeAt(device,(piezoStart+piezo(seconds))/2),command,seconds*1e6,device);
 if(seconds*1e6>40/(-endMode.lambda[0])){
  const phi=endMode.phi,q=device.q,den=[1-q*Math.cos(phi),-q*Math.sin(phi)];
  const derivative=div([-(1-q)*q*Math.sin(phi),(1-q)*q*Math.cos(phi)],mul(den,den));
  const phaseRate=4*Math.PI*RD.n*device.nmPerV/RD.wavelengthNm*(piezoTarget-piezo(seconds))/(RD.tune.tauS*1e6);
  const dot=derivative.map(x=>x*phaseRate*command),correction=div(dot,endMode.lambda);
  const eq=endMode.equilibrium.map(x=>x*command),ar=eq[0]+correction[0],ai=eq[1]+correction[1];
  const powerDerivative=2*(eq[0]*dot[0]+eq[1]*dot[1]);
  const pd=device.darkV+device.gainV*(ar*ar+ai*ai-RD.detector.tauUs*powerDerivative);
  return {ar,ai,pd,drive:command,gate:command*command};
 }
 let t=0,a={...initial};
 while(t<seconds){
  const dt=Math.min(.05e-6,seconds-t);
  a=propagate(a,modeAt(device,piezo(t+dt/2)),command,dt*1e6,device);t+=dt;
 }
 return a;
}
