import {VANE} from './geometry.js';

// The leading side of the rotating vane intersects the beam at y=0.
export const GATE_ANGLE=-Math.atan2(VANE.width/2,VANE.radius);

export function newGate(armed=false){return {armed,first:null,last:null,cycles:0};}

export function captureCrossing(gate,previous,next,start,dt){
 const a=previous.theta-GATE_ANGLE,b=next.theta-GATE_ANGLE;
 if(!gate.armed||!(a<0&&b>=0)||next.omega<=0)return;
 // Hermite interpolation of the passage within one RK4 substep.
 let lo=0,hi=1;
 for(let i=0;i<28;i++){
  const u=(lo+hi)/2,u2=u*u,u3=u2*u;
  const q=(2*u3-3*u2+1)*a+(u3-2*u2+u)*dt*previous.omega
    +(-2*u3+3*u2)*b+(u3-u2)*dt*next.omega;
  if(q<0)lo=u;else hi=u;
 }
 const crossing=start+dt*(lo+hi)/2;
 if(gate.first===null)gate.first=crossing;
 else gate.cycles++;
 gate.last=crossing;
}

export function gateReading(s){
 const quantum=s.instrument.timer==='compact'?.001:.002;
 const elapsed=s.gate.first===null?0:Math.round((s.gate.last-s.gate.first)/quantum)*quantum;
 return {elapsed,cycles:s.gate.cycles,armed:s.gate.armed,places:3};
}
