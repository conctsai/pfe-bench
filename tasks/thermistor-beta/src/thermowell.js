import {G} from './geometry.js';
import {clamp} from './physics.js';
import {platinumOhm,stemConductanceWPerK} from './metrology.js';

export const WELL=Object.freeze({
 minDepthMM:30,maxDepthMM:160,initialDepthMM:128,pitchMM:10,
 headZMM:283,seatZMM:123,waterZMM:169,insertLengthMM:240,
 lowCurrentA:.0001,highCurrentA:.002,
 contactWPerK:.00025,airKA:2.6e-10,pocketMM:3,
 wallParkRatio:.015,wallSeatRatio:.001875,
 insertStemWPerK:1.2e-6,insertCapacityJPerK:.006,
 // Two current leads; the other two Kelvin leads draw negligible current.
 excitationLeadOhm:2*4.9e-7*.240/(Math.PI*(63.5e-6/2)**2),leadHeatToTipFraction:.5
});
export function rtdCurrent(state) {return state.ptHigh?WELL.highCurrentA:WELL.lowCurrentA;}
export function wellCouplings(state) {
 const gap=clamp(WELL.maxDepthMM-state.ptDepthMM,0,WELL.maxDepthMM-WELL.minDepthMM);
 const seated=clamp(1-gap/WELL.pocketMM,0,1),p=G.thermal[state.variant];
 return {
  gapMM:gap,
  contact:1/(1/WELL.contactWPerK+(gap/1000)/WELL.airKA),
  wall:p.sensorConductanceWPerK*(WELL.wallParkRatio*(1-seated)+WELL.wallSeatRatio*seated),
  wallFraction:clamp(state.ptDepthMM/(WELL.headZMM-WELL.waterZMM),0,1)
 };
}
export function sensorRates(state,bath,ntc,rtd,ntcPower) {
 const p=G.thermal[state.variant],c=wellCouplings(state),ambient=state.ambientC;
 const wall=ambient+c.wallFraction*(bath-ambient),contact=c.contact*(rtd-ntc);
 const ptPower=rtdCurrent(state)**2*platinumOhm(rtd);
 const leadToTip=rtdCurrent(state)**2*WELL.excitationLeadOhm*WELL.leadHeatToTipFraction;
 return {
  ntc: (p.sensorConductanceWPerK*(bath-ntc)+stemConductanceWPerK*(ambient-ntc)
   +contact+ntcPower)/(p.sensorTauS*p.sensorConductanceWPerK),
  rtd: (-contact+c.wall*(wall-rtd)+WELL.insertStemWPerK*(ambient-rtd)+ptPower+leadToTip)/WELL.insertCapacityJPerK,
  contactW:contact,ptPowerW:ptPower,leadToTipW:leadToTip,wallC:wall
 };
}
export function advanceWell(state,seconds,resistanceAtC,powerAtResistance) {
 if(seconds===0)return {bathC:state.bathC,temperatureC:state.temperatureC,rtdTemperatureC:state.rtdTemperatureC};
 const p=G.thermal[state.variant],eq=state.heater?Math.max(state.ambientC,state.targetC):state.ambientC;
 const n=Math.ceil(seconds/G.integrationStepS),h=seconds/n,half=Math.exp(-h/(2*p.bathTauS));
 let b=state.bathC,s=state.temperatureC,t=state.rtdTemperatureC;
 const rates=(ss,tt,bb)=>sensorRates(state,bb,ss,tt,powerAtResistance(resistanceAtC(ss),ss));
 for(let i=0;i<n;i++) {
  const bm=eq+(b-eq)*half,bn=eq+(b-eq)*half*half;
  const k1=rates(s,t,b),k2=rates(s+h*k1.ntc/2,t+h*k1.rtd/2,bm);
  const k3=rates(s+h*k2.ntc/2,t+h*k2.rtd/2,bm),k4=rates(s+h*k3.ntc,t+h*k3.rtd,bn);
  s+=h*(k1.ntc+2*k2.ntc+2*k3.ntc+k4.ntc)/6;
  t+=h*(k1.rtd+2*k2.rtd+2*k3.rtd+k4.rtd)/6;b=bn;
 }
 return {bathC:b,temperatureC:s,rtdTemperatureC:t};
}
