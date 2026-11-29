import {G} from './geometry.js';
export const KB_OVER_Q = 8.617333262145e-5; // V K^-1
export const clamp = (x,lo,hi) => Math.max(lo,Math.min(hi,x));
export const quantize = (x,q) => Number((Math.round(x/q)*q).toFixed(9));
export function photocurrent(lux,cell) {
 return Math.max(0,lux) / G.luxPerWm2 * G.areaM2 * cell.responsivity;
}

// Single illuminated junction: I = Iph - I0[exp(Vj/nVT)-1] - Vj/Rsh,
// Vj = I(Rload + Rs). Kelvin voltage is measured across the load only.
export function operatingPoint(lux,loadOhm,cell) {
 if (!Number.isFinite(lux) || lux<0 || !Number.isFinite(loadOhm) || loadOhm<0)
  throw Error('Nonphysical illumination or load');
 const iph=photocurrent(lux,cell), a=cell.ideality*KB_OVER_Q*G.temperatureK;
 let lo=0,hi=iph;
 for(let i=0;i<64;i++) {
  const current=(lo+hi)/2, vj=current*(loadOhm+cell.seriesOhm);
  const loss=cell.saturationA*Math.expm1(Math.min(700,vj/a))+vj/cell.shuntOhm;
  if(current+loss>iph) hi=current; else lo=current;
 }
 const currentA=(lo+hi)/2, voltageV=currentA*loadOhm;
 return {currentA,currentMA:currentA*1000,voltageV,
  junctionV:currentA*(loadOhm+cell.seriesOhm),loadOhm,powerMW:voltageV*currentA*1000};
}

// Used by grading, never by the public reference policy. Optimize the actual
// bounded, 0.1-ohm relay bank, rather than an unreachable continuous resistor.
export function maximumPower(lux,cell) {
 let a=G.loadMin,b=G.loadMax;
 for(let j=0;j<80;j++) {
  const x=a+(b-a)/3,y=b-(b-a)/3;
  if(operatingPoint(lux,x,cell).powerMW<operatingPoint(lux,y,cell).powerMW) a=x;
  else b=y;
 }
 const r=quantize((a+b)/2,G.loadQuantum);
 return [-G.loadQuantum,0,G.loadQuantum]
  .map(d=>operatingPoint(lux,clamp(r+d,G.loadMin,G.loadMax),cell))
  .reduce((best,p)=>p.powerMW>best.powerMW?p:best);
}

// The junction equilibrates electrically much faster than either the LED
// servo or ADC. Midpoint integration resolves the two first-order responses.
export function settle(state,seconds,cell) {
 const count=Math.ceil(seconds/.025);
 if(!count) return;
 const dt=seconds/count, lampTarget=state.lampOn?.73*state.luxSetting:0;
 const adc=Math.exp(-dt/G.meterTauS), light=Math.exp(-dt/G.lampTauS);
 for(let j=0;j<count;j++) {
  const mid=lampTarget+(state.illuminanceLux-lampTarget)*Math.sqrt(light);
  const p=operatingPoint(mid,state.loadOhm,cell);
  state.meterVoltageV=p.voltageV+(state.meterVoltageV-p.voltageV)*adc;
  state.meterCurrentMA=p.currentMA+(state.meterCurrentMA-p.currentMA)*adc;
  // Exact cascade for the linear optical servo + reference ADC. The electrical
  // channels above retain midpoint sampling of the nonlinear junction law.
  state.meterLux=lampTarget+(state.meterLux-lampTarget)*adc+
   (state.illuminanceLux-lampTarget)*G.lampTauS/(G.lampTauS-G.meterTauS)*(light-adc);
  state.illuminanceLux=lampTarget+(state.illuminanceLux-lampTarget)*light;
 }
}

// This is precisely the data printed on the instrument: no unrounded analog
// values, specimen parameters, computed maximum, or private target.
export function meterReading(state) {
 return {
  voltageV:Math.abs(state.meterVoltageV)>G.fullScale.voltageV?null:
   quantize(state.meterVoltageV-.0347+.00035*Math.sin(1.37*state.t+.31),G.resolution.voltageV),
  currentMA:Math.abs(state.meterCurrentMA)>G.fullScale.currentMA?null:
   quantize(1.18*state.meterCurrentMA+4.12+.035*Math.sin(.83*state.t+.79),G.resolution.currentMA),
  lux:quantize(state.meterLux,G.resolution.lux),
  loadOhm:quantize(state.loadOhm,G.resolution.loadOhm),
  luxSet:quantize(state.luxSetting,1),
  requiredLux:state.requiredLux,
  lampOn:state.lampOn,
  settled:state.sinceChange>=G.stableAfterS
 };
}
