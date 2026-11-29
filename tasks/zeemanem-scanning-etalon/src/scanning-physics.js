import {G} from './scanning-geometry.js';
import {transitions} from './physics.js';
export const Q=1.602176634e-19, H=6.62607015e-34, MU0=4*Math.PI*1e-7, EPS0=8.8541878128e-12;
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const relax=(x,target,dt,tau)=>target+(x-target)*Math.exp(-dt/tau);
export const lines=Object.freeze(transitions().map(Object.freeze));
export const nu0=G.c/(G.n*G.lambdaAir);

// Same constitutive magnetic circuit as the legacy instrument; not a B/current label.
export function magneticCircuit(current,turns){
 const mmf=Math.abs(current)*turns;
 let lo=0,hi=mmf/.38;
 for(let k=0;k<48;k++){
  const h=(lo+hi)/2,b=MU0*(h+1.2e6*Math.tanh(h/500));
  if(.38*h+.028*b/MU0>mmf)hi=h;else lo=h;
 }
 const h=(lo+hi)/2;
 return Math.sign(current)*MU0*(h+1.2e6*Math.tanh(h/500));
}
export function hallSensitivity(density){return 1000*.001/(Q*density*.0001);}
export function frequencyLines(em,B){return lines.map(l=>({...l,frequency:nu0+em*B*l.shift/(4*Math.PI)}));}
export function polarizationWeight(q,angle){
 const a=angle*Math.PI/180;
 // Beam along X, field along Z: pi projects on Z, each sigma has half its power along Y.
 return q===0?Math.cos(a)**2:.5*Math.sin(a)**2;
}

// Exact convolution of the lossless Airy Poisson kernel with a Lorentzian line.
// Its kth Fourier harmonic acquires exp(-2*pi*n*L*linewidth*k/c).
export function airyLine(frequency,lengthM,linewidth=G.linewidthHz,R=G.reflectivity){
 const phase=4*Math.PI*G.n*lengthM*frequency/G.c;
 const r=R*Math.exp(-2*Math.PI*G.n*lengthM*linewidth/G.c);
 return (1-R)/(1+R)*(1-r*r)/((1-r)**2+4*r*Math.sin(phase/2)**2);
}
export function transmittedPower(em,B,displacementNm,angle,brightness){
 const length=G.gapMm*.001+displacementNm*1e-9;
 let sum=0;
 for(const l of lines){
  const w=l.strength*polarizationWeight(l.q,angle);
  if(w<1e-15)continue;
  sum+=w*airyLine(nu0+em*B*l.shift/(4*Math.PI),length);
 }
 return G.photonPowerW*brightness*sum;
}
export function detectorEquilibrium(powerW,gain){
 const responsivity=Q*G.quantumEfficiency/(H*nu0);
 return powerW*responsivity*G.multiplication*G.transimpedance*gain;
}
export function detectorNoise(volts,gain){
 const bandwidth=1/(4*G.detectorTau), R=G.transimpedance*gain;
 // Multiplied photoelectron shot noise, excess-noise factor 1.3, plus amplifier noise.
 return Math.sqrt(2*Q*G.multiplication*Math.max(0,volts)*R*1.3*bandwidth+(.0006*gain)**2);
}
export function equilibriumTravel(volts){
 // Twenty 400 pm/V layers plus reversible electrostriction; no assumed linear scan axis.
 return G.piezoNmPerV*(volts+G.electrostrictionPerV*volts*volts);
}
export function oscillatorStep(x,v,target,dt){
 const w=Math.sqrt(G.springNPerM/G.massKg),a=G.dampingRatio*w;
 const b=w*Math.sqrt(1-G.dampingRatio**2),e=x-target;
 const E=Math.exp(-a*dt),C=Math.cos(b*dt),S=Math.sin(b*dt);
 return {x:target+E*(e*C+(v+a*e)*S/b),v:E*(v*C-(a*v+w*w*e)*S/b)};
}
export function capacitance(displacementNm){
 return EPS0*G.sensorAreaM2/((G.sensorGapNm-displacementNm)*1e-9);
}
export function displacementFromCapacitance(C){return G.sensorGapNm-EPS0*G.sensorAreaM2/C*1e9;}
export function scanVoltage(elapsed,period,bias,span){
 const phase=((elapsed%period)+period)%period/period;
 const f=G.forwardFraction;
 return {voltage:bias+span*(phase<f?phase/f:(1-phase)/(1-f)),forward:phase<f,phase};
}
export const adcX=nm=>Math.round(clamp(nm/G.travelNm,0,1)*G.adcMax);
export const adcY=v=>Math.round(clamp(v/G.adcVolts,0,1)*G.adcMax);
export const decodeX=x=>x/G.adcMax*G.travelNm;
export const decodeY=y=>y/G.adcMax*G.adcVolts;
