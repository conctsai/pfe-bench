// Idealized analog function generator: constant-current triangular integrator,
// calibrated voltage-to-sine converter (90 degrees/V), and zero comparator.
// Engineering construction, not a claimed manufacturer model. The source
// voltage drives the real RLC state; no display or answer-dependent shaping.
const TAU=2*Math.PI;
export const GENERATOR={spanMin:.6,spanMax:1.4,centerMin:-.4,centerMax:.4,upMin:.3,upMax:.7,anglePerVolt:Math.PI/2};
export function generatorEnabled(s){return s.task==='rlc'&&s.instrument.kind==='analog'&&Number.isFinite(s.knobs.rampSpan);}
function cycleAt(s,t){return s.drivePhase/TAU+s.knobs.frequency*(t-s.driveEpoch);}
function fraction(cycle){let q=cycle-Math.floor(cycle);if(q<1e-9||q>1-1e-9)q=0;return q;}
export function rampAt(s,t){
 const span=s.knobs.rampSpan,center=s.knobs.rampCenter,up=s.knobs.rampUp,down=1-up;
 let q=fraction(cycleAt(s,t));if(Math.abs(q-down)<1e-9)q=down;
 const falling=q<down,voltage=falling?center+span-2*span*q/down:center-span+2*span*(q-down)/up;
 return {voltage,slope:falling?-2*span*s.knobs.frequency/down:2*span*s.knobs.frequency/up};
}
export function driveSegment(s,t){
 if(!generatorEnabled(s))return null;
 const r=rampAt(s,t),phase=GENERATOR.anglePerVolt*r.voltage-Math.PI/2;
 // cos(phase+w*dt) equals sin(anglePerVolt*ramp). Signed f preserves
 // the direction of the integrator leg without approximating the waveform.
 const f=GENERATOR.anglePerVolt*r.slope/TAU;
 const after=rampAt(s,t+1e-10/s.knobs.frequency);
 return {f,phase,level:after.voltage>=0?s.knobs.amplitude:-s.knobs.amplitude};
}
export function nextDriveBoundary(s,t){
 const cycle=cycleAt(s,t),base=Math.floor(cycle),enabled=generatorEnabled(s);
 let fractions;
 if(enabled){
  const span=s.knobs.rampSpan,center=s.knobs.rampCenter,up=s.knobs.rampUp,down=1-up;
  fractions=s.switches.wave==='SINE'?[down,1]:[down*(span+center)/(2*span),down+up*(span-center)/(2*span),1];
 }else fractions=[.25,.75,1];
 // The cycle endpoint is also a safe transition anchor for the comparator.
 let next=Infinity;for(const b of fractions)if(base+b>cycle+1e-9)next=Math.min(next,base+b);
 if(!Number.isFinite(next))next=base+1+fractions[0];
 return t+(next-cycle)/s.knobs.frequency;
}
