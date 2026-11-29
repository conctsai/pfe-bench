import {NTC,circuits,sensorReading} from './thermometry.js';
export const PLATE_CAPACITY=4;
export const RESISTANCE=4.5;
export const JACKET_CAPACITY={round:16,hex:18};
export const LINING_CONDUCTANCE={round:.8,hex:.72};
export const BASE_CAPACITY={round:6,hex:5};
export const SAMPLE_LINK={round:2,hex:1.65};
export const BOND_ALPHA=.0025;
export const BASE_RESPONSE=NTC.base.C/NTC.base.G,JACKET_RESPONSE=NTC.jacket.C/NTC.jacket.G;
export const jacketCapacity=s=>JACKET_CAPACITY[s.instrument.crucible];
export const liningConductance=s=>LINING_CONDUCTANCE[s.instrument.crucible];
export const baseCapacity=s=>BASE_CAPACITY[s.instrument.crucible];
export const sampleLink=s=>SAMPLE_LINK[s.instrument.crucible];

// ACTIVE original equilibrium constitutive law, on heating AND cooling.
export function temperature(s,enthalpy=s.enthalpy){
  const start=s.solidCapacity*(s.Tm-s.ambient),end=start+s.mass*s.L;
  if(enthalpy<start)return s.ambient+enthalpy/s.solidCapacity;
  if(enthalpy<=end)return s.Tm;
  return s.Tm+(enthalpy-end)/s.liquidCapacity;
}
export const equilibriumTemperature=temperature;
export const specimenTemperature=temperature;
export const equilibriumFraction=(s,H=s.enthalpy)=>Math.max(0,Math.min(1,(H-s.solidCapacity*(s.Tm-s.ambient))/(s.mass*s.L)));
export const sampleHeat=(s,base=s.baseTemperature,sample=temperature(s))=>
  sampleLink(s)*(1+BOND_ALPHA*((base+sample)/2-20))*(base-sample);
export const storedEnergy=s=>s.enthalpy+PLATE_CAPACITY*(s.plateTemperature-s.ambient)
  +baseCapacity(s)*(s.baseTemperature-s.ambient)+jacketCapacity(s)*(s.jacketTemperature-s.ambient)
  +NTC.base.C*(s.sensorTemperature-s.ambient)+NTC.jacket.C*(s.jacketSensorTemperature-s.ambient);
export const electricalPower=s=>s.power&&!s.cutout?s.voltage**2/RESISTANCE:0;

export function integrate(s,duration,G,Kx=s.lidLoss??.12){
  if(duration<=0)return;
  s.excitationEnergy??=0;
  const count=Math.ceil(duration/.02),dt=duration/count;
  const Cj=jacketCapacity(s),Gj=liningConductance(s),Cb=baseCapacity(s);
  function rates(H,plate,base,jacket,sensor,jacketSensor,P){
    const Ts=temperature(s,H),qp=G*(plate-base),qx=sampleHeat(s,base,Ts),qj=Gj*(base-jacket);
    const jacketLoss=s.loss*(jacket-s.ambient),lidLoss=Kx*(Ts-s.ambient);
    const a=circuits(s,sensor,jacketSensor),qb=NTC.base.G*(base-sensor),qk=NTC.jacket.G*(jacket-jacketSensor);
    const shunts=a.base.shuntPower+a.jacket.shuntPower;
    return [qx-lidLoss,(P-qp)/PLATE_CAPACITY,(qp-qx-qj-qb+shunts)/Cb,(qj-jacketLoss-qk)/Cj,
      (qb+a.base.probePower)/NTC.base.C,(qk+a.jacket.probePower)/NTC.jacket.C,jacketLoss+lidLoss,
      shunts+a.base.probePower+a.jacket.probePower];
  }
  for(let i=0;i<count;i++){
    if(s.plateTemperature>=120)s.cutout=true;
    if(s.plateTemperature<=110)s.cutout=false;
    const power=electricalPower(s);
    const v=[s.enthalpy,s.plateTemperature,s.baseTemperature,s.jacketTemperature,
      s.sensorTemperature,s.jacketSensorTemperature,s.heatLoss,s.excitationEnergy];
    const at=(slope,h)=>rates(...v.slice(0,6).map((x,j)=>x+h*slope[j]),power);
    const a=rates(...v.slice(0,6),power),b=at(a,dt/2),c=at(b,dt/2),d=at(c,dt);
    [s.enthalpy,s.plateTemperature,s.baseTemperature,s.jacketTemperature,
      s.sensorTemperature,s.jacketSensorTemperature,s.heatLoss,s.excitationEnergy]=v.map((x,j)=>x+dt*(a[j]+2*b[j]+2*c[j]+d[j])/6);
    s.inputEnergy+=power*dt;
  }
  s.time+=duration;
}
const round=(x,n)=>Number(x.toFixed(n));
export function reading(s){return {
  // Shared renderer/reference native voltage quantization; never true Tx.
  ...sensorReading(s),plate:round(s.plateTemperature,2),ambient:round(s.ambient,2),
  time:round(s.time-s.meterZeroTime,1),energy:round(s.inputEnergy-s.meterZeroEnergy,1),
  voltage:round(s.voltage,1),current:round(s.power&&!s.cutout?s.voltage/RESISTANCE:0,2),
};}
