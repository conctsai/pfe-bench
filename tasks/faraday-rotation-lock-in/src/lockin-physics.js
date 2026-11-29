import {AC} from './lockin-geometry.js';
import {fieldIntegral,meanField,malusPower,rad,quantize} from './physics.js';
const ROOT2=Math.SQRT2,TAU=2*Math.PI;
// 16-point Gauss-Legendre quadrature, on each (possibly partial) reference
// period. This integrates the actual time-dependent light, NOT a fabricated
// harmonic or a steady-state solution. No clock ticks on turns or renders.
const NODES=[.09501250983763744,.2816035507792589,.4580167776572274,.6178762444026438,.755404408355003,.8656312023878318,.9445750230732326,.9894009349916499];
const WEIGHTS=[.1894506104550685,.1826034150449236,.1691565193950025,.1495959888165767,.1246289712555339,.0951585116824928,.06225352393864789,.027152459411754095];
export const emptyCycle=()=>({elapsed:0,dc:0,x:0,y:0,i2:0,ic:0,is:0});
export function instantaneousPower(angleDeg,currentA,glass){
 return malusPower(rad(angleDeg),rad(glass.offsetDeg)+glass.verdet*fieldIntegral(currentA,AC.coil),
  glass.incidentUW,glass.darkUW,glass.leakage);
}
export function advanceAC(state,seconds,glass){
 const period=1/AC.frequencyHz,omega=TAU*AC.frequencyHz;
 const target=state.power?state.currentA*state.polarity:0;
 const integralPerA=fieldIntegral(1,AC.coil),delta=rad(state.analyzerDeg-glass.offsetDeg),phi=rad(state.phaseDeg);
 let left=seconds;
 while(left>1e-13){
  const c=state.cycle,dt=Math.min(left,period-c.elapsed),half=dt/2;
  const startEnvelope=state.envelopeA;
  for(let j=0;j<NODES.length;j++)for(const sign of [-1,1]){
   const u=half*(1+sign*NODES[j]),weight=half*WEIGHTS[j];
   const clock=omega*(c.elapsed+u);
   const envelope=target+(startEnvelope-target)*Math.exp(-u/AC.driverTauS);
   const i=ROOT2*envelope*Math.cos(clock+rad(glass.coilPhaseDeg??0));
   const light=glass.darkUW+glass.incidentUW*(glass.leakage+(1-glass.leakage)*Math.cos(delta-glass.verdet*integralPerA*i)**2);
   // A coherent electrical pickup at the detector amplifier input is a
   // voltage, expressed in its calibrated equivalent-uW gain. It is not
   // optical illumination and does not depend on the analyzer angle.
   const pickup=ROOT2*envelope*(glass.pickupUWperA??0)*Math.cos(clock+rad(glass.pickupPhaseDeg??0));
   const voltage=light+pickup;
   c.dc+=weight*light;
   c.x+=weight*ROOT2*voltage*Math.cos(clock+phi);
   c.y-=weight*ROOT2*voltage*Math.sin(clock+phi);
   c.i2+=weight*i*i;
   c.ic+=weight*ROOT2*i*Math.cos(clock);
   c.is-=weight*ROOT2*i*Math.sin(clock);
  }
  state.envelopeA=target+(startEnvelope-target)*Math.exp(-dt/AC.driverTauS);
  c.elapsed+=dt;left-=dt;
  if(period-c.elapsed<1e-12){
   // Synchronous one-period integrator, followed by the displayed digital
   // first-order low-pass. At fractional periods the completed result holds;
   // the uncompleted integrals continue on the next wait (never reset by read).
   const e=Math.exp(-period/state.timeConstantS),d=Math.exp(-period/AC.meterTauS);
   state.xUW=e*state.xUW+(1-e)*c.x/period;
   state.yUW=e*state.yUW+(1-e)*c.y/period;
   state.dcUW=d*state.dcUW+(1-d)*c.dc/period;
   state.rmsSquaredA=d*state.rmsSquaredA+(1-d)*c.i2/period;
   state.currentX=d*state.currentX+(1-d)*c.ic/period;
   state.currentY=d*state.currentY+(1-d)*c.is/period;
   state.cycle=emptyCycle();state.completedCycles++;
  }
 }
 state.t+=seconds;
}
export function readAC(state){
 const rms=Math.sqrt(Math.max(0,state.rmsSquaredA));
 return {
  power:state.power,polarity:state.polarity,
  setA:quantize(state.currentA,AC.current.resolution),currentRmsA:quantize(rms,.001),
  currentPhaseDeg:rms<.0005?null:quantize(Math.atan2(state.currentY,state.currentX)*180/Math.PI,.01),
  angleDeg:quantize(state.analyzerDeg,.01),phaseDeg:quantize(state.phaseDeg,.01),
  timeConstantS:quantize(state.timeConstantS,.001),frequencyHz:AC.frequencyHz,
  dcUW:quantize(state.dcUW,.001),referenceUW:quantize(state.referenceUW,.001),
  xUW:quantize(state.xUW,.001),yUW:quantize(state.yUW,.001),
  overload:state.dcUW>2000||Math.hypot(state.xUW,state.yUW)>500,
  lengthMM:AC.coil.sampleLength
 };
}
