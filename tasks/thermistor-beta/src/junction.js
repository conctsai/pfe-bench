import {G} from './geometry.js';

// Representative low-current silicon signal junction (1N4148 family).
// Fixed manufactured parameters, independent of the NTC target RNG.
// At these currents the omitted sub-ohm series drop is below 0.1 mV.
export const JUNCTION=Object.freeze({
 saturationA:4.352e-9,ideality:1.906,referenceK:298.15,bandgapEV:1.11,
 kEVPerK:8.617333262145e-5
});
export function junctionParameters(ambientC) {
 const T=ambientC+273.15,d=JUNCTION;
 return {
  alphaV:d.ideality*d.kEVPerK*T,
  logIs:Math.log(d.saturationA)+3*Math.log(T/d.referenceK)
   +d.bandgapEV/d.kEVPerK*(1/d.referenceK-1/T)
 };
}
export function junctionDrop(currentA,parameters) {
 return parameters.alphaV*Math.log1p(currentA/Math.exp(parameters.logIs));
}
export function junctionCurrent(volts,parameters) {
 return Math.exp(parameters.logIs)*Math.expm1(volts/parameters.alphaV);
}

// Linear arm contains both leads and the parallel NTC/conditioner/contact network.
// The double-pole selector moves the *physical* calibrated input shunt, too.
export function junctionBridge(linearOhm,input='bridge',ambientC=22,
 parameters=junctionParameters(ambientC)) {
 if(!(linearOhm>0))throw Error('Nonpositive linear probe arm');
 if(!['bridge','diode'].includes(input))throw Error('Unknown detector input');
 const {sourceV:V,r0Ohm:R,detectorLoadOhm:Rd}=G;
 let armCurrentA,diodeCurrentA,junctionV,armV,referenceV;
 if(input==='bridge') {
  const rth=1/(1/R+1/(Rd+R/2));
  const vth=rth*(V/R+(V/2)/(Rd+R/2));
  let lo=0,hi=vth/(rth+linearOhm);
  for(let i=0;i<52;i++) {
   const current=(lo+hi)/2;
   if(current*(rth+linearOhm)+junctionDrop(current,parameters)>vth)hi=current;else lo=current;
  }
  armCurrentA=(lo+hi)/2;diodeCurrentA=armCurrentA;
  junctionV=junctionDrop(diodeCurrentA,parameters);
  armV=junctionV+armCurrentA*linearOhm;
  referenceV=(V/R+armV/Rd)/(2/R+1/Rd);
 } else {
  let lo=0,hi=V;
  for(let i=0;i<52;i++) {
   const u=(lo+hi)/2,current=junctionCurrent(u,parameters)+u/Rd;
   if(u+current*(R+linearOhm)>V)hi=u;else lo=u;
  }
  junctionV=(lo+hi)/2;diodeCurrentA=junctionCurrent(junctionV,parameters);
  armCurrentA=diodeCurrentA+junctionV/Rd;
  armV=V-armCurrentA*R;referenceV=V/2;
 }
 const bridgeV=armV-referenceV,selectedV=input==='bridge'?bridgeV:junctionV;
 return {
  armCurrentA,diodeCurrentA,armV,referenceV,junctionV,
  voltageMV:bridgeV*1000,selectedMV:selectedV*1000,
  diodePowerW:junctionV*diodeCurrentA,
  detectorPowerW:selectedV**2/Rd,
  standardPowerW:((V-armV)**2+(V-referenceV)**2+referenceV**2)/R,
  sourceCurrentA:(2*V-armV-referenceV)/R
 };
}
