import {BATH} from './geometry.js';
import {advanceCoil,coilRatio,magneticTorqueGain,GALV} from './galvanometer.js';
export function emf(s,T){return s.seebeck*T+s.curvature*T*T+(s.cubic??0)*T*T*T;}
export function immersion(s,p){
 for(const b of s.baths){if(Math.hypot(p.pose.x-b.x,p.pose.y-b.y)>BATH.inner-p.radius+.004)continue;
  if(p.pose.z<BATH.bottom+p.radius-.004)continue;
  const fraction=Math.max(0,Math.min(1,(BATH.water-p.pose.z+p.radius)/(2*p.radius)));
  if(fraction>0)return {bath:b.id,temperature:b.temperature,fraction};
 }return {bath:null,temperature:s.ambient,fraction:0};
}
export function voltage(s){return emf(s,s.probes.hot.temperature)-emf(s,s.probes.cold.temperature)+s.voltageOffset+s.zeroAdjust;}
export function advanceThermal(s,seconds){
 // A lumped spherical metal junction: heat capacity rho*cp*volume, convection
 // h*area*wetFraction. Finite lead conduction is retained at full immersion.
 const dtMax=1/240;
 for(let t=0;t<seconds-1e-12;){const dt=Math.min(dtMax,seconds-t);
  for(const p of Object.values(s.probes)){
   const wet=immersion(s,p),r=p.radius/1000,area=4*Math.PI*r*r,C=7900*440*4*Math.PI*r*r*r/3;
   const fluid=950*area*wet.fraction,air=12*area*(1-wet.fraction),lead=.000006;
   p.temperature+=dt*(fluid*(wet.temperature-p.temperature)+(air+lead)*(s.ambient-p.temperature))/C;
  }
  if(s.optical)advanceCoil(s,dt);
  // Keep the physical buffered voltage channel in mV (the legacy diagnostic
  // indication). Its active filter precedes the moving-coil optical detector.
  const target=s.power?voltage(s):s.zeroAdjust;
  if(s.instrument.meter==='digital')s.indication+=(target-s.indication)*(1-Math.exp(-dt/.16));
  else{const acceleration=70*(target-s.indication)-15*s.needleVelocity;s.needleVelocity+=acceleration*dt;s.indication+=s.needleVelocity*dt;}
  if(s.optical){
   // A fast current-feedback driver uses the stationary Cu sense winding
   // as its programming resistance. It rejects moving-coil back EMF, but
   // provides no position feedback. coilTemperature is the sense-winding
   // temperature (legacy state name). The mirror follows real dipole torque.
   const current=s.power?s.indication/coilRatio(s.coilTemperature):0,theta=GALV.kappa*s.coilDeflection;
   const magneticDrive=current*magneticTorqueGain(theta);
   s.coilVelocity+=dt*(70*(magneticDrive-s.coilDeflection)-15*s.coilVelocity);
   s.coilDeflection+=dt*s.coilVelocity;
  }
  s.time+=dt;t+=dt;
 }
}
export function meterReading(s){const q=s.instrument.meter==='digital'?.001:.005;return Math.round(s.indication/q)*q;}
// Numeric readings available on the powered native scale, never blank or OL.
export function nativeMeterReading(s){
 const digital=s.instrument.meter==='digital';
 if(s.optical||!s.power||(digital?Math.abs(s.indication)>5.5:s.indication<0||s.indication>5))return NaN;
 return meterReading(s);
}
export function temperatureReading(s,id){const b=s.baths.find(b=>b.id===id);if(!b||id==='X')throw Error('No native temperature readout');return s.task==='thermocouple'?Math.round(b.temperature*100)/100:Math.round(b.temperature*10)/10;}
export function calibratedTemperature(rows,value){
 // Invert an EMF-vs-temperature polynomial fitted to three instrument readings.
 const poly=T=>rows.reduce((sum,row,i)=>sum+row.V*rows.reduce((product,other,j)=>i===j?product:product*(T-other.T)/(row.T-other.T),1),0);
 let lo=Math.min(...rows.map(r=>r.T)),hi=Math.max(...rows.map(r=>r.T));for(let i=0;i<60;i++){const mid=(lo+hi)/2;if(poly(mid)<value)lo=mid;else hi=mid;}return (lo+hi)/2;
}
