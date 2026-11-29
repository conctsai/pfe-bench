import {G} from './senarmont-geometry.js';
export const rad=d=>d*Math.PI/180;
export const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export const nearest=(v,q)=>Math.round(v/q)*q;
const add=(a,b)=>[a[0]+b[0],a[1]+b[1]],scale=(a,k)=>[a[0]*k,a[1]*k];
const mul=(a,b)=>[a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]];
export const norm2=E=>E.flat().reduce((sum,v)=>sum+v*v,0);
function axes(E,angle,u,v){
 const c=Math.cos(rad(angle)),s=Math.sin(rad(angle));
 const fast=mul(add(scale(E[0],c),scale(E[1],s)),u);
 const slow=mul(add(scale(E[0],-s),scale(E[1],c)),v);
 return [add(scale(fast,c),scale(slow,-s)),add(scale(fast,s),scale(slow,c))];
}
// Positive azimuth is clockwise from +X. Slow axis carries phase +delta.
export const jonesRetarder=(E,angle,delta)=>axes(E,angle,[1,0],[Math.cos(rad(delta)),Math.sin(rad(delta))]);
export const jonesPolarizer=(E,angle,extinction)=>axes(E,angle,[1,0],[1/Math.sqrt(extinction),0]);

// Incoherent orthogonal source modes; finite P and A extinction are amplitude
// transmissions, not a power offset added after the Jones calculation.
export function pathFraction(delta,angles,calibration,throughSample,slowTransmission=1){
 let sum=0;
 for(const input of [[ [1,0],[0,0] ],[ [0,0],[1,0] ]]){
  let E=jonesPolarizer(input,angles.P,calibration.extinction.P);
  if(throughSample)E=axes(E,G.sampleFast,[1,0],[Math.sqrt(slowTransmission)*Math.cos(rad(delta)),Math.sqrt(slowTransmission)*Math.sin(rad(delta))]);
  E=jonesRetarder(E,angles.Q,calibration.compensatorRetardance);
  E=jonesPolarizer(E,angles.A,calibration.extinction.A);
  sum+=norm2(E)/2;
 }
 return sum;
}

export function circleOverlap(r,R,d){
 d=Math.abs(d);
 if(d>=r+R)return 0;
 if(d<=Math.abs(R-r))return Math.PI*Math.min(r,R)**2;
 const a=Math.acos(clamp((d*d+r*r-R*R)/(2*d*r),-1,1));
 const b=Math.acos(clamp((d*d+R*R-r*r)/(2*d*R),-1,1));
 const lens=Math.sqrt(Math.max(0,(-d+r+R)*(d+r-R)*(d-r+R)*(d+r+R)))/2;
 return r*r*a+R*R*b-lens;
}
// Analytic area integration of a uniform collimated pupil. The glass and
// opaque ring are the same radii and position as the moving rendered carrier.
export function beamFractions(slide){
 const area=Math.PI*G.beamRadius**2;
 const glass=circleOverlap(G.beamRadius,G.clearRadius,slide)/area;
 const outer=circleOverlap(G.beamRadius,G.sampleRadius,slide)/area;
 return {sample:glass,blocked:outer-glass,bypass:1-outer};
}
export function signal(parameters,s){
 const {calibration:c,delta,sourcePower,background,sampleTransmission,compensatorTransmission,slowTransmission=1}=parameters;
 const angles=Object.fromEntries(['P','Q','A'].map(id=>[id,s.axes[id].position-c.zeros[id]]));
 const f=beamFractions(s.slide.position);
 const transmitted=compensatorTransmission*(
  f.sample*sampleTransmission*pathFraction(delta,angles,c,true,slowTransmission)+
  f.bypass*pathFraction(delta,angles,c,false));
 const flux=s.power?sourcePower*transmitted:0;
 return {...f,flux,power:background+flux};
}

// Velocity feedback: dv/dt=(v_demand-v)/tau, dx/dt=v. The position loop is
// bounded to the actuator's physical slew rate; handwheels only change demand.
export function servoStep(position,velocity,target,dt,speed,tau,gain){
 const demand=clamp(gain*(target-position),-speed,speed),e=Math.exp(-dt/tau);
 return {position:position+demand*dt+(velocity-demand)*tau*(1-e),
  velocity:demand+(velocity-demand)*e};
}
// Exact first-order meter response for a linearly changing input over dt.
export function meterStep(value,input0,input1,dt,tau=G.meterTau){
 if(dt===0)return value;
 const oneMinus=-Math.expm1(-dt/tau),slope=(input1-input0)/dt;
 return value+(input0-value)*oneMinus+slope*(dt-tau*oneMinus);
}
