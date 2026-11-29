import {dockContacts} from './thermometry-dock.js';
// Calibrated lumped NTC probes. All constants below are printed on the module.
// No specimen property, random draw, private target or geometric input is used.
export const NTC={
  reference:1000,compliance:24,
  base:{R25:50000,beta:4000,parallel:100000,G:.001,C:.003},
  jacket:{R25:100000,beta:4046,parallel:150000,G:.0008,C:.004},
};
export const resistance=(T,p)=>p.R25*Math.exp(p.beta*(1/(T+273.15)-1/298.15));
export const fromResistance=(R,p)=>1/(1/298.15+Math.log(R/p.R25)/p.beta)-273.15;
export function probeCircuit(T,microamps,p){
  const R=resistance(T,p),I=microamps*1e-6;
  const voltage=Math.min(NTC.compliance,I/(1/R+1/p.parallel));
  return {R,voltage,probePower:voltage*voltage/R,shuntPower:voltage*voltage/p.parallel};
}
export const excitationCurrent=s=>dockContacts(s).connected?(s.excitation??0):0;
export function circuits(s,base=s.sensorTemperature,jacket=s.jacketSensorTemperature){
  const current=excitationCurrent(s);
  return {base:probeCircuit(base,current,NTC.base),jacket:probeCircuit(jacket,current,NTC.jacket)};
}
export function sensorReading(s){
  const a=circuits(s),round=(v,n)=>Number(v.toFixed(n));
  return {sample:round(a.base.voltage*1000,2),jacket:round(a.jacket.voltage*1000,2),
    reference:round(excitationCurrent(s)*1e-3*NTC.reference,3)};
}
export function decodeThermometry(r,certificate){
  if(!certificate.ntc)return {...r};
  const p=certificate.ntc,I=r.reference*1e-3/p.reference;
  if(!(I>0))throw Error('Excitation is zero: no thermometry signal');
  const decode=(v,c)=>{const V=v*.001,conductance=I/V-1/c.parallel;
    if(!(V>0&&conductance>0&&V<p.compliance))throw Error('Unresolved NTC voltage');
    return fromResistance(1/conductance,c);};
  return {...r,sample:decode(r.sample,p.base),jacket:decode(r.jacket,p.jacket)};
}
