import {P} from './period-geometry.js';
import {rad,deg,wrapDeg,quantize} from './physics.js';

export function periodCoilConstantUT(separationM=P.separationM){
 return 1e6*P.mu0*P.turns*P.radiusM**2/(P.radiusM**2+separationM**2/4)**1.5;
}
export function axialField(fieldUT,declinationDeg,azimuthDeg,currentA,coilSkewDeg=0,separationM=P.separationM){
 const a=rad(declinationDeg-azimuthDeg),b=rad(coilSkewDeg),coil=periodCoilConstantUT(separationM)*currentA;
 return {x:fieldUT*Math.sin(a)+coil*Math.sin(b),y:fieldUT*Math.cos(a)+coil*Math.cos(b)};
}
export function periodTargetCurrent(s,d){
 return s.power?s.polarity*s.currentSettingA*d.currentGain*(s.polarity<0?d.reverseGain:1):0;
}
export function jetTorque(s,t){
 const u=(t-s.pulseStartS)/P.pulseDurationS;
 return u>0&&u<1?s.pressurePa*Math.PI*P.jetRadiusM**2*P.jetLeverM*Math.sin(Math.PI*u):0;
}
export function opticalDisplacementMM(angleDeg){
 const a=rad(angleDeg),normal=[Math.sin(a),Math.cos(a)];
 const dot=normal[1],reflected=[-2*dot*normal[0],1-2*dot*normal[1]];
 if(reflected[1]>=-1e-10)return null;
 // A unit-magnification collimated relay unfolds to this receiver plane.
 const displacement=P.opticalLengthMM*reflected[0]/reflected[1];
 return Math.abs(displacement)<=P.opticalHalfWidthMM?displacement:null;
}
export function opticalVoltage(angleDeg,d,t){
 const displacement=opticalDisplacementMM(angleDeg);
 if(displacement===null)return null;
 const u=displacement/P.opticalLengthMM;
 // Nonuniform resistance in the charge-division strip gives a cubic integral.
 return d.opticalZeroV+d.opticalGainV*u+d.opticalCubicV*u**3+
  .00035*Math.sin(37*t+d.noisePhase)+.0002*Math.sin(61*t+2*d.noisePhase);
}
export function coilMeterVoltage(currentA,d,t){
 return d.meterZeroA+d.meterGain*currentA+(d.meterQuadraticPerA??0)*currentA**2+.000025*Math.sin(43*t+d.noisePhase);
}
export function scopeInput(s,d,t,angleDeg,channel=s.channel){
 if(channel===1)return 1.5*Math.sin(2*Math.PI*t);
 const angle=s.opticalReference===0?angleDeg:referenceAngle(s);
 return opticalVoltage(angle,d,t);
}
export function referenceAngle(s){
 return s.opticalReference===3?s.referenceAngleDeg:P.referenceAnglesDeg[s.opticalReference-1];
}
export function susceptibility(d,temperatureC){
 return d.susceptibilityAm2PerT*(1+d.susceptibilitySlopePerK*(temperatureC-20));
}
export function magneticTorque(angleRad,B,d,temperatureC){
 const along=1e-6*(B.x*Math.sin(angleRad)+B.y*Math.cos(angleRad));
 const across=1e-6*(B.x*Math.cos(angleRad)-B.y*Math.sin(angleRad));
 return (d.momentAm2+susceptibility(d,temperatureC)*along)*across;
}
export function newScope(){return {mode:'idle',startS:0,next:0,samples:[],channel:0,spanS:10};}
export function triggerScope(s){s.scope={mode:'recording',startS:s.t,next:0,samples:[],channel:s.channel,spanS:10*s.timebaseS};}

// The source has inductance, resistive heating and a finite-bandwidth feedback
// amplifier. The pivot is a constrained rotational DOF, not an angle setter.
export function advancePeriod(s,seconds,d){
 if(seconds===0)return;
 const target=periodTargetCurrent(s,d),n=Math.ceil(seconds/P.stepS),dt=seconds/n;
 const drag=d.dragKgM2S+(s.damper?P.brakeDrag:0);
 const f=([I,a,v,temp,voltage,head],t)=>{
  const B=axialField(d.fieldUT,d.declinationDeg,s.azimuthDeg,I,d.coilSkewDeg,s.separationMM/1000);
  const twist=a-rad(s.anchorDeg),R=P.coilResistanceOhm*(1+.00393*(temp-20));
  const command=R*target+P.feedbackOhm*(target-I);
  return [(voltage-R*I)/P.inductanceH,v,
   (magneticTorque(a,B,d,head)-drag*v-
    d.torsionNm*(twist+d.torsionCubic*twist**3)+jetTorque(s,t)*Math.cos(a))/d.inertiaKgM2,
   (I*I*R-(temp-20)/P.thermalResistanceKPerW)/P.heatCapacityJPerK,
   (command-voltage)/P.amplifierTauS,
   (20+.65*(temp-20)-head)/30];
 };
 const plus=(a,b,k)=>a.map((x,i)=>x+k*b[i]);
 let y=[s.currentA,rad(s.needleAngleDeg),rad(s.needleVelocityDegS),s.temperatureC,s.sourceVoltageV,s.headTemperatureC];
 for(let j=0;j<n;j++){
  const t=s.t+j*dt,k1=f(y,t),k2=f(plus(y,k1,dt/2),t+dt/2),
   k3=f(plus(y,k2,dt/2),t+dt/2),k4=f(plus(y,k3,dt),t+dt);
  const next=y.map((x,i)=>x+dt/6*(k1[i]+2*k2[i]+2*k3[i]+k4[i]));
  const q=s.scope;
  if(q.mode==='recording'){
   while(q.next<=P.scopeIntervals){
    const indicated=q.next*q.spanS/P.scopeIntervals,at=q.startS+indicated/d.clockGain;
    if(at>t+dt+1e-10)break;
    const fraction=Math.max(0,Math.min(1,(at-t)/dt));
    const angle=deg(y[1]+fraction*(next[1]-y[1]));
    const input=scopeInput(s,d,at,angle,q.channel);
    q.samples.push(input===null?null:quantize(Math.max(-4,Math.min(4,input)),P.voltageQuantumV));
    q.next++;
   }
   if(q.next>P.scopeIntervals)q.mode='hold';
  }
  y=next;
 }
 s.currentA=y[0];s.needleAngleDeg=deg(y[1]);s.needleVelocityDegS=deg(y[2]);
 s.temperatureC=y[3];s.sourceVoltageV=y[4];s.headTemperatureC=y[5];s.t+=seconds;
}

// Only the single selected ADC sample is readable. No sample array, extrema,
// edge times, averages, counts, periods or reduced parameters leave this API.
export function periodReading(s){
 const q=s.scope,index=Math.round(s.cursorFraction*P.scopeIntervals);
 const channel=q.mode==='idle'?s.channel:q.channel,span=q.mode==='idle'?10*s.timebaseS:q.spanS;
 return {
  currentA:quantize(s.meterRawA,P.currentQuantumA),
  opticalV:s.opticalRawV===null?null:quantize(s.opticalRawV,P.voltageQuantumV),
  azimuthDeg:quantize(s.azimuthDeg,.1),anchorDeg:quantize(s.anchorDeg,.1),
  separationMM:quantize(s.separationMM,.1),temperatureC:quantize(s.temperatureC,.1),
  headTemperatureC:quantize(s.headTemperatureC,.1),referenceAngleDeg:quantize(s.referenceAngleDeg,.05),
  power:s.power,polarity:s.polarity,damper:s.damper,pressurePa:quantize(s.pressurePa,1),
  opticalReference:s.opticalReference,meterReference:s.meterReference,channel:s.channel,
  timebaseS:s.timebaseS,
  scope:{mode:q.mode,channel,timebaseS:span/10,voltsPerDiv:s.voltsPerDiv,offsetV:quantize(s.scopeOffsetV,.01),
   cursorTimeS:quantize(index*span/P.scopeIntervals,.001),
   cursorV:index<q.samples.length?q.samples[index]:null,spanS:span}
 };
}
export function refreshReadings(s,d){
 const current=s.meterReference===0?s.currentA:s.meterReference===1?0:s.meterReference===2?.1:.2;
 s.meterRawA=coilMeterVoltage(current,d,s.t);
 const angle=s.opticalReference===0?wrapDeg(s.needleAngleDeg):referenceAngle(s);
 s.opticalRawV=opticalVoltage(angle,d,s.t);
}
