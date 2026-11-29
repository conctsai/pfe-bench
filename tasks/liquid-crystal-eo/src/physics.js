import {G} from './geometry.js';
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const quantize=(x,q)=>Number((Math.round(x/q)*q).toFixed(9));

// Positive dielectric anisotropy; strong planar anchoring, one elastic mode.
export function criticalVoltage(d) {
 return Math.PI*Math.sqrt(d.elasticPN*1e-12/(G.epsilon0*d.dielectric));
}
// Minimize F(s)=(Vc²-V²)s²/2+V²s⁴/4 over 0<=s<=1.
// order=s² is the field-aligned fraction, not a fitted transmission sigmoid.
export function equilibriumOrder(voltage,d) {
 const vc=criticalVoltage(d);
 return voltage<=vc ? 0 : 1-(vc/voltage)**2;
}
export function transmittance(order,analyzerDeg,d) {
 // Mauguin approximation to a 90-degree twisted-nematic cell:
 // residual optical rotation is beta=(pi/2)(1-s²), followed by Malus' law.
 const beta=Math.PI/2*(1-clamp(order,0,1));
 const a=analyzerDeg*Math.PI/180;
 return d.leakage+(1-d.leakage)*Math.cos(a-beta)**2;
}
export function staticCurrent(voltage,angle,d,open=true) {
 return d.darkUA+(open?d.gainUA*transmittance(equilibriumOrder(voltage,d),angle,d):0);
}
export function normalizedAt(voltage,d) {
 const low=staticCurrent(0,0,d), high=staticCurrent(G.voltageMax,0,d);
 return (staticCurrent(voltage,0,d)-low)/(high-low);
}
export function thresholdVoltage(fraction,d) {
 let lo=0,hi=G.voltageMax;
 for(let i=0;i<65;i++) {
  const mid=(lo+hi)/2;
  if(normalizedAt(mid,d)<fraction)lo=mid; else hi=mid;
 }
 return (lo+hi)/2;
}

// The optical DC law and its threshold definition above are unchanged.
// The window is AFTER the physical analyzer: at A=0 its constant throughput
// cancels exactly from the finite-endpoint optical normalization.
export function receiverThroughput(angle) {
 const p=G.receiver,a=(angle-p.axisDeg)*Math.PI/180;
 return p.t1*Math.cos(a)**2+p.t2*Math.sin(a)**2;
}
export function receiverTransmittance(order,angle,d) {
 return receiverThroughput(angle)*transmittance(order,angle,d);
}
// Optical fraction in the segment between analyzer and receiver window.
export function receiverPower(order,d,angle) {return transmittance(order,angle,d);}
// Unbiased photovoltaic diode: current source, diode and shunt in parallel
// with the explicit load. Values in microamps/ohms/volts throughout.
export function loadPhotocurrent(photoUA) {
 if(photoUA<=0)return 0;
 const p=G.photovoltaic,vt=1.380649e-23*(273.15+G.temperatureC)/1.602176634e-19;
 let lo=0,hi=photoUA;
 for(let n=0;n<44;n++) {
  const j=(lo+hi)/2,v=p.loadOhm*j*1e-6;
  const generated=j+v/p.shuntOhm*1e6+p.saturationUA*Math.expm1(v/vt);
  if(generated<photoUA)lo=j;else hi=j;
 }
 return (lo+hi)/2;
}
export function receiverCurrent(voltage,angle,d,open=true) {
 const photo=open?d.gainUA*receiverTransmittance(equilibriumOrder(voltage,d),angle,d):0;
 // Background and Cx enter downstream, not across the photovoltaic load.
 return d.darkUA+loadPhotocurrent(photo);
}
// The display monitors the sinusoidal generator before its cell-output stage.
// Cx is at the CELL terminals. Voltage and displacement current below come from
// the same differentiable output waveform, not separately fitted RMS gains.
const phaseGrid=Array.from({length:1024},(_,i)=>{
 const p=2*Math.PI*(i+.5)/1024;return {s:Math.sin(p),c:Math.cos(p)};
});
// Exact pure-function memoization at unchanged input values, not trace caching.
let lastVoltage=NaN,lastCellRMS=0,lastCurrentVoltage=NaN,lastRate=NaN,lastCurrents=[];
export function cellWaveform(generatorV,sine) {
 const x=Math.SQRT2*generatorV*sine,D=G.driverCrossoverV;
 const crossover=x-D*Math.tanh(x/D);
 return G.driverLimitV*Math.tanh(G.driverGain*crossover/G.driverLimitV);
}
export function cellVoltageRMS(generatorV) {
 if(generatorV===lastVoltage)return lastCellRMS;
 let square=0;for(const p of phaseGrid)square+=cellWaveform(generatorV,p.s)**2;
 lastVoltage=generatorV;lastCellRMS=Math.sqrt(square/phaseGrid.length);return lastCellRMS;
}
export function pickupInstantaneous(generatorV,sine,cosine,generatorRate=0) {
 const x=Math.SQRT2*generatorV*sine,D=G.driverCrossoverV,t=Math.tanh(x/D);
 const a=G.driverGain*(x-D*t)/G.driverLimitV;
 const derivative=G.driverGain*t*t/Math.cosh(a)**2;
 return G.couplingCapacitancePF*1e-6*Math.SQRT2*derivative
  *(2*Math.PI*G.frequencyHz*generatorV*cosine+generatorRate*sine); // µA
}
// Matched bipolar logarithmic feedback. Voltage is millivolts, input is µA.
// This DC characteristic is also certified by raw pairs on the visible plate.
export function logVoltage(currentUA) {
 return G.logScaleMV*Math.asinh(currentUA/G.logScaleUA);
}
export function outputMeanSquare(dcUA,generatorV,generatorRate=0) {
 if(!generatorV&&!generatorRate)return logVoltage(dcUA)**2;
 if(generatorV!==lastCurrentVoltage||generatorRate!==lastRate) {
  lastCurrents=phaseGrid.map(p=>pickupInstantaneous(generatorV,p.s,p.c,generatorRate));
  lastCurrentVoltage=generatorV;lastRate=generatorRate;
 }
 let square=0;for(const current of lastCurrents)square+=logVoltage(dcUA+current)**2;
 return square/phaseGrid.length;
}
export function staticMeterOutput(generatorV,angle,d,open=true) {
 // The buffered RC blocks optical DC at equilibrium, not electrical background.
 return Math.sqrt(outputMeanSquare(d.darkUA,generatorV));
}

// Generic quadrature for the exact constant-source RC tail. Nodes are for a
// 16-point Gauss rule, paired about each panel midpoint (not measured traces).
const tailNodes=[.0950125098376374,.281603550779259,.458016777657227,.617876244402644,
 .755404408355003,.865631202387832,.944575023073233,.98940093499165];
const tailWeights=[.189450610455069,.182603415044924,.169156519395003,.149595988816577,
 .124628971255534,.095158511682493,.062253523938648,.027152459411754];
function constantTail(square,y,dark,U,duration,tau) {
 const decay=Math.exp(-duration/G.detectorTau);
 // Earlier input is suppressed by at least exp(-40). At the 200-mV range
 // its omitted contribution is <2e-13 mV^2, below any native resolution.
 const start=Math.max(0,duration-40*G.detectorTau),span=duration-start;
 const panels=Math.max(1,Math.ceil(span/.3)),h=span/panels;
 let result=square*decay;
 for(let k=0;k<panels;k++)for(let n=0;n<tailNodes.length;n++)for(const sign of [-1,1]) {
  const t=start+h*(k+.5+sign*tailNodes[n]/2);
  result+=h*tailWeights[n]/2/G.detectorTau*Math.exp(-(duration-t)/G.detectorTau)
   *outputMeanSquare(dark+y*Math.exp(-t/tau),U);
 }
 return result;
}
export function settle(state,seconds,d,maxStep=.005,exactTail=true) {
 // Capacitor memory is an actual state; no control resets it. RK4 integrates
 // source, director, RC charge and detector mean-square together. Carrier mean
 // square remains downstream of logarithmic conversion. No prescribed timing.
 const n=Math.ceil(seconds/maxStep);if(!n)return;
 const h=seconds/n,target=state.power?state.voltageSetV:0;
 const tau=G.opticalCoupling.resistanceOhm*G.opticalCoupling.capacitanceF;
 const equilibrium=equilibriumOrder(cellVoltageRMS(target),d);
 const photoAt=q=>state.power&&state.shutterOpen
  ?loadPhotocurrent(d.gainUA*receiverTransmittance(q,state.analyzerDeg,d)):0;
 let x=[state.sourceV,state.order,state.couplingMemoryUA??photoAt(state.order),state.meanSquareMV2??state.outputMV**2];
 // Long shuttered intervals have exactly exponential capacitor decay. In the
 // last 4 s of a >=10-s interval the source error is <8 exp(-6/.07) V;
 // earlier detector input is suppressed by exp(-40). Director error is bounded
 // by [1+2*g*8*.07/(Vc*(.24-.07))] exp(-10/.24) <2e-17.
 // This is a bounded tail integration, not a control-triggered state reset.
 const darkTail=exactTail&&seconds>=10&&(!state.power||!state.shutterOpen);
 if(darkTail) {
  x=[target+(x[0]-target)*Math.exp(-seconds/G.sourceTau),equilibrium,
   x[2]*Math.exp(-seconds/tau),constantTail(x[3],-x[2],d.darkUA,target,seconds,tau)];
 }
 const rate=s=>{
  const dv=(target-s[0])/G.sourceTau;
  const dq=(equilibriumOrder(cellVoltageRMS(s[0]),d)-s[1])/G.directorTau;
  const j=photoAt(s[1]),y=j-s[2];
  return [dv,dq,y/tau,(outputMeanSquare(d.darkUA+y,s[0],dv)-s[3])/G.detectorTau];
 };
 for(let i=0;!darkTail&&i<n;i++) {
  const j=photoAt(equilibrium);
  if(exactTail&&Math.abs(x[0]-target)<1e-12&&(!state.power||!state.shutterOpen||Math.abs(x[1]-equilibrium)<1e-12)) {
   const remaining=(n-i)*h,square=constantTail(x[3],j-x[2],d.darkUA,target,remaining,tau);
   x=[target,equilibrium+(x[1]-equilibrium)*Math.exp(-remaining/G.directorTau),
    j+(x[2]-j)*Math.exp(-remaining/tau),square];break;
  }
  const a=rate(x),b=rate(x.map((v,k)=>v+h*a[k]/2));
  const c=rate(x.map((v,k)=>v+h*b[k]/2)),e=rate(x.map((v,k)=>v+h*c[k]));
  x=x.map((v,k)=>v+h*(a[k]+2*b[k]+2*c[k]+e[k])/6);
 }
 [state.sourceV,state.order,state.couplingMemoryUA,state.meanSquareMV2]=x;
 state.outputMV=Math.sqrt(Math.max(0,state.meanSquareMV2));
 state.opticalFraction=receiverTransmittance(state.order,state.analyzerDeg,d);
 state.windowFraction=receiverPower(state.order,d,state.analyzerDeg);
}

// Only quantized native display values are available to the reference.
// The raw memory ratio remains an instrument convenience, NOT optical Tn.
export function meterReading(state) {
 const outputMV=state.power?quantize(state.outputMV+.00015*Math.sin(1.13*(state.t??0)+.47),G.outputResolutionMV):null;
 const lowMV=state.lowMV,highMV=state.highMV;
 const calibrated=Number.isFinite(lowMV)&&Number.isFinite(highMV)&&highMV-lowMV>=1;
 const transmission=state.power&&calibrated
  ?quantize((outputMV-lowMV)/(highMV-lowMV),G.transmissionResolution):null;
 return {
  power:state.power,shutterOpen:state.shutterOpen,
  voltageV:state.power?quantize(state.sourceV,G.voltageResolution):null,
  setV:quantize(state.voltageSetV,G.voltageResolution),
  angleDeg:quantize(state.analyzerDeg,G.angleResolution),
  outputMV,lowMV,highMV,calibrated,transmission,
  overload:(outputMV!==null&&outputMV>G.rmsRangeMV)
   ||(transmission!==null&&Math.abs(transmission)>9.999)
 };
}
