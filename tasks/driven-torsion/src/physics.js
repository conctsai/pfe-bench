import {G} from './geometry.js';
import {photodiodeSignal} from './sensor.js';
import {createFrontend,advanceFrontend,frontendVoltages} from './frontend.js';
export const TAU = 2*Math.PI;
export const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
export const quantize = (x,q) => Math.round(x/q)*q;
export const rad = x => x*Math.PI/180;
export const deg = x => x*180/Math.PI;

// I theta'' + b theta' + k theta = torque sin(phase), all SI internally.
export function response(frequencyHz, torqueNm, d) {
 const w=TAU*frequencyHz, a=d.stiffness-d.inertia*w*w, b=d.damping*w;
 return {amplitude:torqueNm/Math.hypot(a,b), lag:Math.atan2(b,a)};
}
export function properties(d) {
 const w0=Math.sqrt(d.stiffness/d.inertia), Q=d.inertia*w0/d.damping;
 return {f0:w0/TAU, Q, frequency:w0/TAU*Math.sqrt(1-1/(2*Q*Q))};
}

// Exact linear propagation between encoder samples. Phase is continuous when
// the frequency is changed; theta and angular velocity never jump at a knob turn.
export function propagate(theta, velocity, phase, frequencyHz, torqueNm, seconds, d) {
 const w=TAU*frequencyHz, gamma=d.damping/(2*d.inertia);
 const w0sq=d.stiffness/d.inertia, wd=Math.sqrt(w0sq-gamma*gamma);
 const {amplitude:A,lag}=response(frequencyHz,torqueNm,d);
 const p=phase-lag, next=p+w*seconds;
 const x=theta-A*Math.sin(p), v=velocity-A*w*Math.cos(p);
 const c=Math.cos(wd*seconds), s=Math.sin(wd*seconds), e=Math.exp(-gamma*seconds);
 return {
  theta:A*Math.sin(next)+e*(x*c+(v+gamma*x)*s/wd),
  velocity:A*w*Math.cos(next)+e*(v*c-(gamma*v+w0sq*x)*s/wd)
 };
}
const sampleSeconds=G.recorder.sampleSeconds;
const recordLength=Math.round(G.recorder.windowSeconds/sampleSeconds)+1;
function inputSignal(s,angle,t) {
 if(s.sourceMode!=='REF')return photodiodeSignal(angle);
 const v=G.frontend.biasV+G.reference.amplitudeV*Math.sin(TAU*G.reference.frequencyHz*(t-s.referenceStartedAt));
 return {voltageA:v,voltageB:v};
}
export function toggleSource(s) {
 s.sourceMode=s.sourceMode==='REF'?'HEAD':'REF';
 if(s.sourceMode==='REF')s.referenceStartedAt=s.t;
 s.settingEpoch=(s.settingEpoch??0)+1; // no mechanical, stop-latch or capacitor reset
}
function sampleEncoder(s) {
 if(s.recorder.held)return;
 const samples=s.recorder.samples;
 samples.push({timeSeconds:quantize(s.t,sampleSeconds),
  ...frontendVoltages(s.frontend),
  epoch:s.settingEpoch,frequencyHz:s.frequencyHz,torqueMnM:s.torqueMnM,
  power:s.power,clipped:s.clipped,source:s.sourceMode,
  refAge:s.sourceMode==='REF'?s.t-s.referenceStartedAt:null});
 if(samples.length>recordLength)samples.shift();
}
// A drive change marks subsequent samples; it must not erase a held record
// or reset position, velocity, drive phase, the encoder clock, or the cursor.
export function resetAcquisition(s) {
 s.sinceChange=0; s.clipped=false; s.settingEpoch=(s.settingEpoch??-1)+1;
 if(!s.recorder) {
  s.t??=0;s.sourceMode??='HEAD';s.referenceStartedAt??=0;
  s.encoderTick=Math.floor(s.t/sampleSeconds+1e-9);
  s.frontend=createFrontend(s.angleRad);
  s.recorder={held:false,cursorSeconds:0,rangeIndex:G.recorder.defaultRange,samples:[]};
  sampleEncoder(s);
 }
}
export function toggleHold(s) {
 s.recorder.held=!s.recorder.held;
 // Restart, rather than join two stretches separated by missing samples.
 if(!s.recorder.held)s.recorder.samples=[];
}
export function turnCursor(s,turns) {
 s.recorder.cursorSeconds=quantize(clamp(s.recorder.cursorSeconds+turns*G.cursor.perTurn,
  G.cursor.min,G.cursor.max),G.cursor.resolution);
}
export function changeRange(s) {
 s.recorder.rangeIndex=(s.recorder.rangeIndex+1)%G.recorder.rangesVPerDiv.length;
}
export function settle(s, seconds, d) {
 if(seconds===0)return;
 const end=s.t+seconds, w=TAU*s.frequencyHz;
 const torque=s.power?s.torqueMnM*1e-3:0, stop=rad(G.stopDeg);
 // Settings and material coefficients are constant within one public wait.
 // Factor only repeated scalar arithmetic; retain the same exact propagator,
 // RK4 stages, integration interval, stop contacts and fixed ADC clock.
 const gamma=d.damping/(2*d.inertia),w0sq=d.stiffness/d.inertia;
 const wd=Math.sqrt(w0sq-gamma*gamma);
 const {amplitude:A,lag}=response(s.frequencyHz,torque,d);
 function atDuration(duration) {
  const c=Math.cos(wd*duration),sin=Math.sin(wd*duration),e=Math.exp(-gamma*duration);
  return (theta,velocity,phase)=>{
   const p=phase-lag,next=p+w*duration;
   const x=theta-A*Math.sin(p),v=velocity-A*w*Math.cos(p);
   return {
    theta:A*Math.sin(next)+e*(x*c+(v+gamma*x)*sin/wd),
    velocity:A*w*Math.cos(next)+e*(v*c-(gamma*v+w0sq*x)*sin/wd)
   };
  };
 }
 function step(dt) {
  if(dt<=0)return;
  const n=Math.max(1,Math.ceil(dt/G.frontend.maxStepSeconds-1e-9)),h=dt/n;
  const halfway=atDuration(h/2),whole=atDuration(h);
  for(let i=0;i<n;i++) {
   const begin=inputSignal(s,s.angleRad,s.t+i*h);
   const mid=halfway(s.angleRad,s.velocityRadS,s.drivePhase);
   const next=whole(s.angleRad,s.velocityRadS,s.drivePhase);
   const middle=inputSignal(s,clamp(mid.theta,-stop,stop),s.t+(i+.5)*h);
   s.angleRad=next.theta;s.velocityRadS=next.velocity;
   if(Math.abs(s.angleRad)>stop) {
    const sign=Math.sign(s.angleRad);s.angleRad=sign*stop;
    if(sign*s.velocityRadS>0)s.velocityRadS*=-.15;
    s.clipped=true;
   }
   advanceFrontend(s.frontend,begin,middle,inputSignal(s,s.angleRad,s.t+(i+1)*h),h);
   s.drivePhase=(s.drivePhase+w*h)%TAU;s.sinceChange+=h;
  }
 }
 // Fixed hardware sampling clock, independent of how wait is partitioned.
 const lastTick=Math.floor(end/sampleSeconds+1e-9);
 for(let tick=s.encoderTick+1;tick<=lastTick;tick++) {
  const t=tick*sampleSeconds;
  step(t-s.t); s.t=t; s.encoderTick=tick; sampleEncoder(s);
 }
 step(end-s.t); s.t=end;
}
// Only labels and raw values actually printed on the recorder are returned.
// The plotted samples remain renderer input, not a numerical reference API.
export function instrumentReading(s) {
 const r=s.recorder, samples=r.samples, last=samples.at(-1), first=samples[0];
 const selected=samples[Math.round(r.cursorSeconds/sampleSeconds)];
 const recordStatus=!last?'EMPTY':first.epoch!==last.epoch?'MIXED':
  last.clipped?'STOP':last.power?'RUN':'OFF';
 return {
  power:s.power,status:s.clipped?'STOP':s.power?'RUN':'OFF',sourceMode:s.sourceMode,
  recordSource:last?.source??null,
  referenceOriginAgeSeconds:first?.source==='REF'&&last?.source==='REF'?quantize(first.refAge,.001):null,
  frequencyHz:quantize(s.frequencyHz,G.frequency.resolution),
  torqueMnM:quantize(s.torqueMnM,G.torque.resolution),
  recordMode:r.held?'HOLD':'LIVE',recordStatus,
  recordFrequencyHz:last?.frequencyHz??null,recordTorqueMnM:last?.torqueMnM??null,
  originSeconds:first?.timeSeconds??null,
  spanSeconds:quantize(Math.max(0,samples.length-1)*sampleSeconds,sampleSeconds),
  cursorSeconds:r.cursorSeconds,cursorA_V:selected?.voltageA??null,cursorB_V:selected?.voltageB??null,
  rangeVPerDiv:G.recorder.rangesVPerDiv[r.rangeIndex]
 };
}
