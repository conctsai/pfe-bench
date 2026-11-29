import {BRASS_RADIUS,GATE_EDGE} from './geometry.js';

const TAU=2*Math.PI;
export const polarMoment=diameter=>Math.PI*diameter**4/32;
export const stiffness=(GPa,diameter,length)=>GPa*1e9*polarMoment(diameter/1000)/(length/1000);
export function inertia(s){
 return s.deckInertia+s.mass*((BRASS_RADIUS/1000)**2+s.radii.reduce((sum,r)=>sum+(r/1000)**2,0));
}
export function coefficients(s){
 const I=inertia(s),k=stiffness(s.modulus,s.diameter,s.length);
 const gamma=s.damping/(2*I),omega0Squared=k/I;
 return {I,k,gamma,omega0Squared,wd:Math.sqrt(omega0Squared-gamma**2)};
}

// Closed-form solution of I θ″ + c θ′ + k θ = 0 for fixed carriage positions.
export function evolve({gamma,omega0Squared,wd},{theta,omega},dt){
 const decay=Math.exp(-gamma*dt),c=Math.cos(wd*dt),sinOverW=Math.sin(wd*dt)/wd;
 return {
  theta:decay*(theta*c+(omega+gamma*theta)*sinOverW),
  omega:decay*(omega*c-(gamma*omega+omega0Squared*theta)*sinOverW)
 };
}

export function newGate(armed=false){return {armed,first:null,last:null,cycles:0};}

// Manually started/stopped clock: it neither detects turning points nor counts cycles.
export function gateReading(s){
 const places=s.instrument.timer==='drum'?1:3;
 const elapsed=s.gate.first===null?0:Number(((s.gate.armed?s.time:s.gate.last)-s.gate.first).toFixed(places));
 return {elapsed,armed:s.gate.armed,places};
}

export function gaugeReading(s){
 const quantum=s.instrument.gauge==='dial'?.005:.001;
 return Number((Math.round(s.gap/quantum)*quantum).toFixed(3));
}

export function inferModulus(diameter,length,mass,first,second){
 const [a,b]=[first,second].map(({elapsed,cycles,radii})=>{
  if(!(elapsed>0&&cycles>=1&&radii.length===2))throw Error('Incomplete timing observation');
  return {T2:(elapsed/cycles)**2,rsq:radii.reduce((sum,r)=>sum+(r/1000)**2,0)};
 });
 const deltaI=mass*(b.rsq-a.rsq),deltaT2=b.T2-a.T2;
 if(!(deltaI>0&&deltaT2>0&&diameter>0&&length>0&&mass>0))throw Error('Unresolved change in period or inertia');
 const k=TAU**2*deltaI/deltaT2;
 return k*(length/1000)/polarMoment(diameter/1000)/1e9;
}
