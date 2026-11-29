import {G} from './geometry.js';
export const MU0=4e-7*Math.PI;
export const rad=d=>d*Math.PI/180;
export const deg=r=>r*180/Math.PI;
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function quantize(v,q) {
 const n=Number((Math.round(v/q)*q).toFixed(10));
 return Object.is(n,-0)?0:n;
}

// Finite solenoid on its axis. Arguments x in m, current in A; result T.
export function axialField(x,currentA,coil) {
 const a=coil.length/1000,R=coil.radius/1000;
 const f=u=>u/Math.hypot(R,u);
 return MU0*coil.turns*currentA/(2*a)*(f(x+a/2)-f(x-a/2));
}

// Exact longitudinal integral through the centered glass, in T m.
// Center can be varied for independent checks of the field integration.
export function fieldIntegral(currentA,coil,centerM=0) {
 const a=coil.length/1000,R=coil.radius/1000,L=coil.sampleLength/1000;
 const F=x=>Math.hypot(R,x+a/2)-Math.hypot(R,x-a/2);
 return MU0*coil.turns*currentA/(2*a)*(F(centerM+L/2)-F(centerM-L/2));
}
export function meanField(currentA,coil) {
 return fieldIntegral(currentA,coil)/(coil.sampleLength/1000);
}
export function malusPower(analyzerRad,polarizationRad,incidentUW,darkUW,leakage) {
 return darkUW+incidentUW*(leakage+(1-leakage)*Math.cos(analyzerRad-polarizationRad)**2);
}
export function opticalPower(analyzerDeg,currentA,coil,glass) {
 const polarization=rad(glass.offsetDeg)+glass.verdet*fieldIntegral(currentA,coil);
 return malusPower(rad(analyzerDeg),polarization,glass.incidentUW,glass.darkUW,glass.leakage);
}

// First-order current driver and photometer. No time elapses on knob turns.
// Midpoint integration of the optical response during the electrical transient.
export function evolve(state,seconds,coil,glass) {
 const target=state.power?state.polarity*state.currentA:0;
 let I=state.coilA,P=state.opticalUW;
 const transient=Math.min(seconds,8),steps=Math.ceil(transient/.005);
 const dt=steps?transient/steps:0;
 const ei=Math.exp(-dt/G.current.tau),ep=Math.exp(-dt/G.meter.tau);
 for(let j=0;j<steps;j++) {
  const mid=target+(I-target)*Math.sqrt(ei);
  const light=opticalPower(state.analyzerDeg,mid,coil,glass);
  P=light+(P-light)*ep;
  I=target+(I-target)*ei;
 }
 if(seconds>transient) {
  const rest=seconds-transient;
  I=target+(I-target)*Math.exp(-rest/G.current.tau);
  const light=opticalPower(state.analyzerDeg,I,coil,glass);
  P=light+(P-light)*Math.exp(-rest/G.meter.tau);
 }
 return {coilA:I,opticalUW:P};
}

// These are exactly the quantized quantities printed on the real instrument.
export function displayed(state,coil) {
 return {
  power:state.power,polarity:state.polarity,
  setA:quantize(state.currentA,G.current.resolution),
  currentA:quantize(state.coilA,G.current.resolution),
  fieldMT:quantize(1000*meanField(state.coilA,coil),G.meter.fieldResolutionMT),
  angleDeg:quantize(state.analyzerDeg,G.analyzer.resolution),
  powerUW:quantize(state.opticalUW,G.meter.powerResolution),
  overload:state.opticalUW>G.meter.fullScaleUW,
  lengthMM:coil.sampleLength,
  calibrationMTperA:quantize(1000*meanField(1,coil),.0001)
 };
}
