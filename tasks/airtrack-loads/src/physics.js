// SI force balance for a taut, inextensible string and a constrained glider.
// The hanging load and pulley inertia participate in acceleration, never in
// a precomputed stopwatch value. All optical events come from the trajectory.
import {ropeGeometry} from './geometry.js';
export const GRAVITY=9.80665;
export const rad=d=>d*Math.PI/180;
export function coefficients(s,velocity=s.v){
 const g=s.gravity??GRAVITY,r=ropeGeometry(s),angle=rad(s.slope),coupled=s.hangingMass+s.pulleyEquivalent,drive=s.hangingMass*g*r.ratio-s.mass*g*Math.sin(angle),normal=s.mass*g*Math.cos(angle)-s.hangingMass*g*r.normalRatio,mu=s.air?0:s.dryFriction;
 if(!s.air&&Math.abs(velocity)<1e-10&&Math.abs(drive)<=mu*normal)return {A:0,k:0,total:s.mass+coupled*r.ratio*r.ratio,stuck:true};
 const sign=Math.abs(velocity)>1e-10?Math.sign(velocity):Math.sign(drive),projection=r.ratio+mu*sign*r.normalRatio,total=s.mass+coupled*r.ratio*projection,force=s.hangingMass*g*projection-s.mass*g*(Math.sin(angle)+mu*sign*Math.cos(angle))-coupled*r.ratioDerivative*projection*velocity*velocity;
 return {A:force/total,k:(s.air?s.drag:.04)/total,total,stuck:false};
}
export function evolve(x,v,dt,{A,k,stuck=false}){
 if(stuck)return {x,v:0};
 if(k<1e-12)return {x:x+v*dt+A*dt*dt/2,v:v+A*dt};
 const z=k*dt,e=-Math.expm1(-z),integral=z<1e-3?dt*dt*(.5-z/6+z*z/24-z*z*z/120):(dt-e/k)/k;
 return {x:x+v*e/k+A*integral,v:v*(1-e)+A*e/k};
}
// Monotone event root, using the same continuous segment as the integrator.
export function crossingTime(x,v,dt,coef,boundary){
 let lo=0,hi=dt;const increasing=evolve(x,v,dt,coef).x>=x;
 for(let i=0;i<44;i++){const mid=(lo+hi)/2,p=evolve(x,v,mid,coef).x;if((p<boundary)===increasing)lo=mid;else hi=mid;}
 return (lo+hi)/2;
}
export function timerReadings(s){
 const q=s.instrument.timer==='dual'?1e-5:1e-4;
 const quant=x=>x===null?null:Math.round(x/q)*q;
 return {t1:quant(s.timing[0].duration),t2:quant(s.timing[1].duration),T:quant(s.timing[0].entry!==null&&s.timing[1].entry!==null?s.timing[1].entry-s.timing[0].entry:null),resolution:q};
}
export function levelReading(s){return Math.round(Math.max(-26,Math.min(26,s.slope*140))*10)/10;}
export function inferAcceleration({t1,t2,T,width}){
 if(!(t1>0&&t2>0&&T>0))throw Error('Incomplete optical timing');
 const v1=width/1000/t1,v2=width/1000/t2,dt=T+(t2-t1)/2,a=(v2-v1)/dt;
 if(!(a>0))throw Error('Nonpositive measured acceleration');
 return a;
}
export function inferMass(readings){
 const {hangingMass,pulleyEquivalent}=readings,a=inferAcceleration(readings);
 return hangingMass*GRAVITY/a-hangingMass-pulleyEquivalent;
}
