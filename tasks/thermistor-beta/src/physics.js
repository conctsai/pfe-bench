import {G} from './geometry.js';

export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

export function resistanceOhm(temperatureC, betaK, r25Ohm) {
 return r25Ohm * Math.exp(
  betaK * (1 / (temperatureC + 273.15) - 1 / G.referenceK)
 );
}

// Original unloaded primitives remain available for independent legacy checks.
export function bridgeMV(resistance) {
 return 1000 * G.sourceV * (resistance / (G.r0Ohm + resistance) - .5);
}
export function sensorPowerW(resistance) {
 return G.sourceV ** 2 * resistance / (G.r0Ohm + resistance) ** 2;
}

/*
 Bath: B' = (E-B)/tauB, E = max(ambient,target) with heater on, ambient otherwise.
 Bead: C*S' = Gbath*(B-S) + Gstem*(ambient-S) + element electrical power.
 The stem path conducts to the exposed head, not to the water thermostat.
 The two existing thermal states remain. Bath forcing is analytic; bead RK4.
 Default Gstem=0 and the default power retain the original primitive model.
*/
export function advanceThermal(state,seconds,resistanceAtC,
 powerAtResistance=sensorPowerW,stemConductanceWPerK=0) {
 if (seconds === 0) return {bathC:state.bathC,temperatureC:state.temperatureC};
 const p=G.thermal[state.variant];
 const equilibrium=state.heater?Math.max(state.ambientC,state.targetC):state.ambientC;
 const capacity=p.sensorTauS*p.sensorConductanceWPerK;
 const count=Math.ceil(seconds/G.integrationStepS),h=seconds/count;
 const halfDecay=Math.exp(-h/(2*p.bathTauS)),decay=halfDecay*halfDecay;
 let bath=state.bathC,sensor=state.temperatureC;
 const rate=(s,b)=>(b-s)/p.sensorTauS
  +(stemConductanceWPerK*(state.ambientC-s)+powerAtResistance(resistanceAtC(s),s))/capacity;
 for(let i=0;i<count;i++) {
  const middleBath=equilibrium+(bath-equilibrium)*halfDecay;
  const finalBath=equilibrium+(bath-equilibrium)*decay;
  const k1=rate(sensor,bath);
  const k2=rate(sensor+h*k1/2,middleBath);
  const k3=rate(sensor+h*k2/2,middleBath);
  const k4=rate(sensor+h*k3,finalBath);
  sensor+=h*(k1+2*k2+2*k3+k4)/6;
  bath=finalBath;
 }
 return {bathC:bath,temperatureC:sensor};
}
