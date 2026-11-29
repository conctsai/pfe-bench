import {TUBE} from './geometry.js';
export const GRAVITY=9.80665;
export function faxen(d,D=2*TUBE.inner){const x=d/D;return 1-2.10444*x+2.08877*x**3-.94813*x**5;}
export function wetFraction(ball,tube=TUBE){
 if(Math.hypot(ball.position[0],ball.position[1])>tube.inner-ball.radius+.005||ball.position[2]<tube.bottom+ball.radius-.005)return 0;
 const h=Math.max(0,Math.min(2*ball.radius,tube.water-ball.position[2]+ball.radius));
 return Math.min(1,h*h*(3*ball.radius-h)/(4*ball.radius**3));
}
export function coefficients(s,b){
 const tube=s.tube??TUBE,wet=wetFraction(b,tube),r=b.radius/1000,V=4*Math.PI*r**3/3,m=b.density*V;
 const drag=6*Math.PI*r*(s.eta*wet/faxen(2*b.radius,2*tube.inner)+.000018*(1-wet));
 return {wet,q:drag/m,az:-GRAVITY*1000*(1-s.fluidDensity*wet/b.density)};
}
// Exponential integration of m*dv/dt=gravity-buoyancy-linear drag. The force
// coefficients are recomputed from geometry each substep, never from a speed keyframe.
export function integrate(s,b,dt){
 const {q,az,wet}=coefficients(s,b),e=Math.exp(-q*dt),phi=-Math.expm1(-q*dt)/q,psi=(dt-phi)/q;
 return {velocity:b.velocity.map((v,i)=>v*e+(i===2?az:0)*phi),delta:b.velocity.map((v,i)=>v*phi+(i===2?az:0)*psi),wet};
}
export function terminalSpeed(s,b){return GRAVITY*(b.density-s.fluidDensity)*(2*b.radius/1000)**2*faxen(2*b.radius,2*(s.tube??TUBE).inner)/(18*s.eta);}
export function reynolds(s,b){return s.fluidDensity*Math.hypot(...b.velocity)/1000*(2*b.radius/1000)/s.eta;}
export function clockReading(s){return s.instrument.timer==='analog'?Math.round(s.clock*5)/5:Math.floor((s.clock+1e-7)*100)/100;}
export function viscosityFromReadings({diameter,ballDensity,fluidDensity,distance,time,tubeDiameter}){return (diameter/1000)**2*(ballDensity-fluidDensity)*GRAVITY*time*faxen(diameter,tubeDiameter)/(18*distance/1000);}

export const sphereCertificate=ball=>({diameter:Number((2*ball.radius).toFixed(2)),density:ball.density});

export function identifyLiquid(samples,tubeDiameter){
 if(!Number.isFinite(tubeDiameter)||tubeDiameter<=0)throw Error('Invalid bore diameter');
 const points=samples.map(({diameter,density,distance,time})=>{
  if([diameter,density,distance,time].some(x=>!Number.isFinite(x)||x<=0)||diameter/tubeDiameter>=.1)throw Error('Invalid falling-sphere measurements');
  return {density,q:18*(distance/1000)/time/((diameter/1000)**2*GRAVITY*faxen(diameter,tubeDiameter))};
 });
 if(points.length<2)throw Error('At least two spheres are required');
 const n=points.length,x=points.reduce((sum,p)=>sum+p.q,0)/n,y=points.reduce((sum,p)=>sum+p.density,0)/n;
 const variance=points.reduce((sum,p)=>sum+(p.q-x)**2,0);
 if(variance<1e-10)throw Error('Indistinguishable calibrated velocities');
 const eta=points.reduce((sum,p)=>sum+(p.q-x)*(p.density-y),0)/variance;
 const rho=y-eta*x;
 if(!(eta>0&&rho>0))throw Error('Nonphysical liquid estimate');
 return {eta,rho};
}
