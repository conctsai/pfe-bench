// Exact interval solution of the driven primary series RL circuit.
// Changing controls anchors a new interval to the actual current and phase.
import {coupledDriveAt} from './coupled-drive.js';
const TAU=2*Math.PI;

export function drivePhase(segment,time){
 return (segment.phase+TAU*segment.frequency*(time-segment.start))%TAU;
}

export function driveAt(segment,time,series){
 if(series.secondary)return coupledDriveAt(segment,time,series);
 const {start,initial,phase,frequency,amplitude,output}=segment;
 const {inductance:L,resistance:R}=series;
 const omega=TAU*frequency,phi=Math.atan2(omega*L,R);
 const peak=output?amplitude/Math.hypot(R,omega*L):0;
 const dt=time-start;
 const transient=(initial-peak*Math.cos(phase-phi))*Math.exp(-dt*R/L);
 const angle=drivePhase(segment,time)-phi;
 return {
  current:peak*Math.cos(angle)+transient,
  derivative:-omega*peak*Math.sin(angle)-R/L*transient
 };
}
