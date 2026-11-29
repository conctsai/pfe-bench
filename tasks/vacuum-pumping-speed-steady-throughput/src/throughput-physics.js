// Primary volumetry shares molar flux with the chamber inlet.
// Soap-film volume is the INTEGRAL of the SAME inlet flux used by the chamber.
import {chamberSpeed,pumpSpeed,clamp,ATM_PA} from './physics.js';
import {T,referencePressurePa,sideVolumeL} from './throughput-geometry.js';

// Integrated compressible Poiseuille flow: Q=π r^4 (Pb²-p²)/(16 μ L).
// m³→L and mm→m are explicit. The needle gives effective flow area ∝ lift,
// hence r_h^4 ∝ a²; full-bore hydraulic radius is private, not a flow scale.
export function capillaryFullFlow(radiusMm,lengthMm,viscosityPas,upstreamPa) {
 return 1000*Math.PI*(radiusMm/1000)**4*upstreamPa**2/(16*viscosityPas*(lengthMm/1000));
}
// Long-capillary viscous approximation; rarefied outlet and thermal effects
// are not resolved. Primary volumetry measures the delivered gas independently.
export function waterVapourPa(temperatureK) {
 const [A,B,C]=T.waterAntoine;
 return 133.322368*10**(A-B/(C+temperatureK-273.15));
}
export function primaryPressurePa(filmActive,device) {
 return device.meterPressurePa+(device.coupled&&filmActive?4*T.surfaceTensionNm/(T.boreRadiusMm/1000):0);
}
export function iceVapourPa(temperatureK) {
 return 611.657*Math.exp(-6140*(1/temperatureK-1/273.16));
}
// The sample cell is held at meter temperature. Filling exchanges both species;
// an isolated cold surface removes water but conserves the dry-gas inventory.
export function referenceCellRates(x,setting,device,filmActive) {
 const tm=x.meterTemperatureK;
 const vapour=waterVapourPa(tm),pb=primaryPressurePa(filmActive,device);
 return {
  referenceDry:(setting===1?(pb-vapour)/tm-x.referenceDry:0)/T.referenceFillTauS,
  referenceWater:setting===1?(vapour/tm-x.referenceWater)/T.referenceFillTauS:
   setting===2?(iceVapourPa(T.referenceColdK)/T.referenceColdK-x.referenceWater)/T.referenceCondenseTauS:0
 };
}
export function inletThroughput(p,inlet,device,thermal={}) {
 const a=clamp(inlet,0,1), b=primaryPressurePa(thermal.filmActive,device);
 const tm=thermal.meterTemperatureK??device.meterTemperatureK;
 const dry=device.coupled?1-waterVapourPa(tm)/b:1;
 const thermalFactor=device.coupled?dry*T.temperatureK/tm/(tm/T.temperatureK)**.7:1;
 return device.inletMaxQ*a*a*(b/device.meterPressurePa)**2*
  Math.max(0,1-(Math.max(0,p)/b)**2)*thermalFactor;
}
export function apertureFraction(a) {
 const x=1-2*clamp(a,0,1);return (Math.acos(x)-x*Math.sqrt(Math.max(0,1-x*x)))/Math.PI;
}
export function nonidealSpeed(p,valve,device,pump=true) {
 if(!pump||valve<=0)return 0;
 const s=pumpSpeed(p,device.pumpLps)/(1+p/device.pumpRolloffPa);
 const c=device.lineLps*apertureFraction(valve)**2*(1+p/device.lineTransitionPa);
 return s>0?s*c/(s+c):0;
}
export function gaugeSourcePressure(p,controls) {
 return controls.gaugeSource>0?referencePressurePa(controls.gaugeSource-1):p;
}
export function gaugePlay(previous,pressure,halfWidthPa) {
 return clamp(previous,pressure-halfWidthPa,pressure+halfWidthPa);
}
export function adsorbedEquilibrium(p,temperatureK) {
 const half=T.wallHalfPa*Math.exp(T.wallThermalK*(1/T.temperatureK-1/temperatureK));
 return T.wallCapacityPaL*Math.max(0,p)/(Math.max(0,p)+half);
}
// A preloaded diaphragm has a quadratic compliance in its specified band.
// The differential capacitive bridge measures (C+ - C-)/(C+ + C-).
export function gaugeBridgeReading(p,headTemperatureK,device) {
 const deflection=T.gaugeGapMm*(p+device.gaugeCurve*p*p/100)/1000;
 const gap=T.gaugeGapMm/1000,epsilon=8.8541878128e-12,area=T.gaugeElectrodeMm2/1e6;
 const x=clamp(deflection/1000,-.95*gap,.95*gap);
 const plus=epsilon*area/(gap-x),minus=epsilon*area/(gap+x);
 return device.gaugeZeroPa+1000*device.gaugeGain*(plus-minus)/(plus+minus)
  +T.gaugeThermalPaPerK*(headTemperatureK-293.15);
}
// Bounded, sample-and-hold electronic noise. Reading the same display twice
// without advancing the clock cannot create additional independent samples.
export function gaugeReadNoise(age,noiseKey) {
 let x=(Math.floor(age*20)^noiseKey)>>>0;
 x=Math.imul(x^(x>>>16),0x45d9f3b);x=Math.imul(x^(x>>>16),0x45d9f3b);x^=x>>>16;
 return T.gaugeNoiseBoundPa*(2*(x>>>0)/4294967295-1);
}
export function throughputRates(p,g,controls,device,age=controls.elapsedS??0) {
 const q=inletThroughput(p,controls.inlet,device);
 const speed=device.nonideal?nonidealSpeed(p,controls.valve,device,controls.pump):chamberSpeed(p,controls.valve,device,controls.pump);
 const background=device.backgroundQ+(device.nonideal?device.outgasAmplitudeQ*Math.exp(-age/device.outgasTauS):0);
 const source=gaugeSourcePressure(p,controls);
 return {p:(background+q-speed*p)/device.volumeL,
  g:(source-g)/(device.gaugeTauS*(device.nonideal&&source<g?5:1)),
  film:1000*q/device.meterPressurePa*(device.nonideal?device.meterTemperatureK/device.temperatureK:1)};
}
export function freshFilm() {
 return {active:false,volumeMl:0,ageS:0,launches:0,
  maximumVolumeMl:0,motion:[]};
}
// Each flux is n R Tref, in Pa L/s. Pressure derivatives also include p dT/T.
// The molecular side capillary resolves thermal transpiration. Its flux and
// reversible Langmuir storage cannot be represented by a constant vessel V.
export function coupledRates(x,controls,device,age,filmActive) {
 const tc=x.temperatureK,ts=x.sideTemperatureK,tm=x.meterTemperatureK;
 const dtc=(293.15+(controls.pump?17:0)-tc)/360;
 const dts=(293.15+(controls.pump?9:0)-ts)/420;
 const dtm=(293.15+(controls.pump?17:0)-tm)/600;
 const q=inletThroughput(x.pressure,controls.inlet,device,{meterTemperatureK:tm,filmActive});
 const bg=device.backgroundQ+device.outgasAmplitudeQ*Math.exp(-age/device.outgasTauS);
 const j=T.sideConductanceLps*Math.sqrt(T.temperatureK)*
  (x.sidePressurePa/Math.sqrt(ts)-x.pressure/Math.sqrt(tc));
 const dw=(adsorbedEquilibrium(x.pressure,tc)-x.adsorbedPaL)/T.wallTauS;
 const speed=nonidealSpeed(x.pressure,controls.valve,device,controls.pump);
 const source=gaugeSourcePressure(x.pressure,controls);
 const pb=primaryPressurePa(filmActive,device),dry=1-waterVapourPa(tm)/pb;
 return {pressure:((q+bg+j-dw)*tc/T.temperatureK-speed*x.pressure)/device.volumeL+x.pressure*dtc/tc,
  sidePressurePa:-j*ts/(T.temperatureK*sideVolumeL())+x.sidePressurePa*dts/ts,
  adsorbedPaL:dw,temperatureK:dtc,sideTemperatureK:dts,meterTemperatureK:dtm,
  gauge:(source-x.gauge)/(device.gaugeTauS*(source<x.gauge?5:1)),
  headTemperatureK:(293.15+(controls.pump?14:0)-x.headTemperatureK)/180,
  film:1000*q/pb*tm/T.temperatureK/dry,
  ...referenceCellRates(x,controls.humidityRef,device,filmActive)};
}
export function launchFilm(film) {
 // Single-film launch interlock: a second press cannot erase a moving film.
 if(film.active)return false;
 Object.assign(film,{active:true,volumeMl:0,ageS:0,launches:film.launches+1});
 return true;
}
export function evolveThroughput(gas,film,seconds,controls,device,maxStep=.025) {
 if(device.coupled)return evolveCoupled(gas,film,seconds,controls,device,maxStep);
 let p=gas.pressure,g=gas.gauge,headTemperatureK=gas.headTemperatureK??293.15;
 if(seconds===0)return {...gas};
 const n=Math.ceil(seconds/Math.min(maxStep,device.gaugeTauS/8)),dt=seconds/n;
 const before=film.volumeMl, age0=film.ageS, wasActive=film.active;
 for(let i=0;i<n;i++) {
  const age=(controls.elapsedS??0)+i*dt;
  const a=throughputRates(p,g,controls,device,age);
  const b=throughputRates(p+a.p*dt/2,g+a.g*dt/2,controls,device,age+dt/2);
  const c=throughputRates(p+b.p*dt/2,g+b.g*dt/2,controls,device,age+dt/2);
  const d=throughputRates(p+c.p*dt,g+c.g*dt,controls,device,age+dt);
  p=clamp(p+dt*(a.p+2*b.p+2*c.p+d.p)/6,0,ATM_PA);
  g=clamp(g+dt*(a.g+2*b.g+2*c.g+d.g)/6,0,ATM_PA);
  if(film.active) {
   const dv=dt*(a.film+2*b.film+2*c.film+d.film)/6;
   const v0=film.volumeMl,v1=v0+dv;
   // Only physical film motion and the open outlet are integrated here.
   const fraction=v1>=T.exitMl && dv>0 ? (T.exitMl-v0)/dv : 1;
   film.ageS+=dt*fraction;
   film.volumeMl=Math.min(T.exitMl,v1);
   if(v1>=T.exitMl)film.active=false; // film drains at the open outlet, not a solid stop
   film.maximumVolumeMl=Math.max(film.maximumVolumeMl,film.volumeMl);
  }
 }
 const warmTarget=293.15+(controls.pump?14:0);
 headTemperatureK=warmTarget+(headTemperatureK-warmTarget)*Math.exp(-seconds/180);
 if(wasActive)film.motion.push({fromVolumeMl:before,toVolumeMl:film.volumeMl,fromAgeS:age0,toAgeS:film.ageS,waitS:seconds});
 return {pressure:p,gauge:g,...(device.nonideal?{headTemperatureK}: {})};
}
export function evolveCoupled(gas,film,seconds,controls,device,maxStep=.025) {
 if(seconds===0)return {...gas};
 let x={...gas};
 const fields=['pressure','gauge','headTemperatureK','sidePressurePa','adsorbedPaL','temperatureK','sideTemperatureK','meterTemperatureK','referenceDry','referenceWater'];
 const n=Math.ceil(seconds/Math.min(maxStep,device.gaugeTauS/8)),dt=seconds/n;
 const before=film.volumeMl,age0=film.ageS,wasActive=film.active;
 const stage=(r,scale)=>Object.fromEntries(fields.map(k=>[k,x[k]+r[k]*scale]));
 for(let i=0;i<n;i++) {
  const age=(controls.elapsedS??0)+i*dt;
  const a=coupledRates(x,controls,device,age,film.active);
  const b=coupledRates(stage(a,dt/2),controls,device,age+dt/2,film.active);
  const c=coupledRates(stage(b,dt/2),controls,device,age+dt/2,film.active);
  const d=coupledRates(stage(c,dt),controls,device,age+dt,film.active);
  for(const k of fields)x[k]+=dt*(a[k]+2*b[k]+2*c[k]+d[k])/6;
  x.pressure=clamp(x.pressure,0,ATM_PA);x.sidePressurePa=clamp(x.sidePressurePa,0,ATM_PA);
  x.gaugePlayPa=gaugePlay(x.gaugePlayPa,x.gauge,device.gaugePlayHalfPa);
  if(film.active) {
   const dv=dt*(a.film+2*b.film+2*c.film+d.film)/6,v0=film.volumeMl,v1=v0+dv;
   const fraction=v1>=T.exitMl&&dv>0?(T.exitMl-v0)/dv:1;
   film.ageS+=dt*fraction;film.volumeMl=Math.min(T.exitMl,v1);
   if(v1>=T.exitMl)film.active=false;
   film.maximumVolumeMl=Math.max(film.maximumVolumeMl,film.volumeMl);
  }
 }
 if(wasActive)film.motion.push({fromVolumeMl:before,toVolumeMl:film.volumeMl,fromAgeS:age0,toAgeS:film.ageS,waitS:seconds});
 return x;
}

// Offline reduction from a visibly measured volume difference and the manually
// started/stopped clock. No private needle coefficient or pump data needed.
export function flowFromTransit(meterPressurePa,gateVolumeMl,intervalS) {
 if(!(meterPressurePa>0 && gateVolumeMl>0 && intervalS>0) ||
  ![meterPressurePa,gateVolumeMl,intervalS].every(Number.isFinite))throw Error('Resolved film transit required');
 return meterPressurePa*(gateVolumeMl/1000)/intervalS;
}
export function speedFromSteadyPoints(low,high) {
 const dp=high.pressurePa-low.pressurePa,dq=high.throughputPaLps-low.throughputPaLps;
 if(!(dp>0 && dq>0) || !Number.isFinite(dp+dq))throw Error('Two distinct equilibria required');
 return dq/dp;
}
