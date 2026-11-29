import {A,SIDE_AREA_MM2,SIDE_CAPACITY_ML,gasVolumeML} from './air-geometry.js';
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const quantize=(x,q)=>Number((Math.round(x/q)*q).toPrecision(14));

// Integrating the parabolic profile gives R=8 μ L/(π r⁴). This version
// converts the SI resistance to Pa / (mL/s), not to mPa / (mL/min).
export function resistance(mu,lengthMM,radiusMM) {
 return 8*mu*(lengthMM/1000)/(Math.PI*(radiusMM/1000)**4)*1e-6;
}
export function motorInterval(v0,target,seconds,tau) {
 const oneMinus=-Math.expm1(-seconds/tau);
 return {rate:target+(v0-target)*(1-oneMinus),volume:target*seconds+(v0-target)*tau*oneMinus};
}
export function circuit(sideML,gasPV,gasSyringeML,pumpRate,mu,atmospherePa=A.atmospherePa,auxGasML=0) {
 const x=sideML*1000/SIDE_AREA_MM2;
 const gasPa=gasPV/gasVolumeML(x,gasSyringeML,auxGasML);
 const ro=resistance(mu,A.outlet.lengthMM,A.outlet.radiusMM);
 const rs=resistance(mu,A.side.leadMM+x,A.side.radiusMM);
 const rf=resistance(mu,A.feed.lengthMM,A.feed.radiusMM);
 // Kirchhoff volume conservation at the Y: Qp = Qo + Qs.
 // Side liquid sees gas pressure through its *wetted*, variable resistance.
 let qs=(ro*pumpRate-(gasPa-atmospherePa))/(ro+rs);
 // An atmospheric break prevents suction of waste/air. The two end guards
// isolate the sensing bore only at a liquid boundary, not at an arbitrary time.
 qs=Math.min(qs,pumpRate);
 if(sideML<=0&&qs<0||sideML>=SIDE_CAPACITY_ML&&qs>0)qs=0;
 const outRate=pumpRate-qs,junctionPa=ro*outRate;
 return {sideRate:qs,outRate,junctionPa,pumpPa:junctionPa+rf*pumpRate,gasPa};
}
export function limitedRate(wanted,sideML,gasPV,gasML,mu,atmospherePa,auxGasML=0) {
 const load=q=>circuit(sideML,gasPV,gasML,q,mu,atmospherePa,auxGasML).pumpPa;
 if(load(wanted)<=A.pump.pressureLimitPa)return wanted;
 let lo=0,hi=wanted;
 for(let i=0;i<36;i++){const m=(lo+hi)/2;if(load(m)>A.pump.pressureLimitPa)hi=m;else lo=m;}
 return (lo+hi)/2;
}

// RK4 of liquid storage and gas mole inventory, driven by the exact motor
// trajectory. gasPV is nRT in Pa*mL, NOT a measured or reported pressure.
// For the open vent, compressible isothermal capillary flow gives
// d(nRT)/dt = (P_atm²-P_g²)/(2 R_air). A closed valve conserves nRT exactly.
export function airStep({sideML,gasPV,gasML,gasSpeed,ventOpen,atmospherePa,auxGasML=0},mu,h,qAt,deliveredML) {
 function f(u,n,t) {
  const v=gasML+gasSpeed*t;
  const c=circuit(clamp(u,0,SIDE_CAPACITY_ML),n,v,qAt(t),mu,atmospherePa,auxGasML);
  return [c.sideRate,ventOpen?(atmospherePa**2-c.gasPa**2)/(2*A.gas.ventResistancePaSPerML):0];
 }
 const k1=f(sideML,gasPV,0);
 const k2=f(sideML+k1[0]*h/2,gasPV+k1[1]*h/2,h/2);
 const k3=f(sideML+k2[0]*h/2,gasPV+k2[1]*h/2,h/2);
 const k4=f(sideML+k3[0]*h,gasPV+k3[1]*h,h);
 const next=clamp(sideML+h*(k1[0]+2*k2[0]+2*k3[0]+k4[0])/6,
  0,Math.min(SIDE_CAPACITY_ML,sideML+deliveredML));
 return {sideML:next,gasPV:gasPV+h*(k1[1]+2*k2[1]+2*k3[1]+k4[1])/6,
  outML:deliveredML-(next-sideML)};
}

// Exactly the quantities on the LCDs/encoder scales. Neither pressure drop,
// fluid flow inferred from pressure, nor any specimen parameter is exposed.
export function airReading(s) {
 return {
  rateMLMin:quantize(s.rateMLMin,A.resolution.rateMLMin),
  deliveredML:quantize(s.deliveredML,A.resolution.volumeML),
  clockS:quantize(s.clockS,A.resolution.timeS),
  remainingML:quantize(s.pumpML,.001),
  xMM:quantize(s.meniscusMM,A.resolution.xMM),
  gasML:quantize(s.gasML,A.resolution.gasML),
  gasSetML:quantize(s.gasSetML,A.resolution.gasML),
  barometerKPa:quantize(s.atmospherePa/1000,A.resolution.barometerKPa),
  temperatureC:A.temperatureC,ventOpen:s.ventOpen,gasMoving:s.ventOpen&&Math.abs(s.gasML-s.gasSetML)>.0005,
  mode:s.refilling?'refill':s.running?'run':s.pumpML<=1e-10?'empty':'hold',
  motorMoving:s.pumpVelocityMLPerS>1e-5,
  endGuard:s.meniscusMM<=.001?'Y END':s.meniscusMM>=A.side.lengthMM-.001?'AIR END':null,
  forceLimit:s.forceLimit
 };
}
