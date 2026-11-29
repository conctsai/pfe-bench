// Direct voltage drive, virtual-earth transimpedance current sensing. SI units.
// No series reference capacitor. Only measured current enters the digitizer math.
import {EPS0,initialMemory,polarization} from './physics.js';
export const MODES=['sine','dc+','dc-'];
export function createCurrentDynamics(material,specimen,polarity=0) {
 const memory=initialMemory(material,polarity),P=polarization(material,memory);
 return {memory,P,D:P,Q:specimen.areaM2*P,E:0,sampleV:0,currentA:0,
  dielectricA:0,switchingA:0,leakageA:0,t:0,drivePhase:0};
}
export function currentStep(dyn,material,specimen,voltage,dt) {
 if(!(dt>0&&Number.isFinite(dt)&&Number.isFinite(voltage)))throw Error('Invalid current step');
 const {areaM2:A,thicknessM:d,conductanceS:g}=specimen;
 const oldP=dyn.P,oldV=dyn.sampleV,E=voltage/d;
 const relax=-Math.expm1(-dt/material.tau);
 material.domains.forEach((h,i)=>{
  if(E>=h.up)dyn.memory.relay[i]=1;
  else if(E<=h.down)dyn.memory.relay[i]=-1;
  dyn.memory.fractions[i]+=relax*(dyn.memory.relay[i]-dyn.memory.fractions[i]);
 });
 const P=polarization(material,dyn.memory),D=P+EPS0*material.epsilon*E;
 const switchingA=A*(P-oldP)/dt;
 const dielectricA=A*EPS0*material.epsilon/d*(voltage-oldV)/dt;
 // Mean ohmic current over the integration step; it carries real dissipated energy.
 const leakageA=g*(oldV+voltage)/2;
 Object.assign(dyn,{P,D,Q:A*D,E,sampleV:voltage,switchingA,dielectricA,leakageA,
  currentA:switchingA+dielectricA+leakageA,t:dyn.t+dt});
 return dyn;
}
export function driveCurrent(dyn,material,specimen,{amplitudeV,frequencyHz,mode='sine',intervals=1024},seconds,onStep=()=>{}) {
 if(!(Number.isFinite(seconds)&&seconds>=0&&seconds<=120&&Number.isFinite(frequencyHz)&&frequencyHz>0&&Number.isFinite(amplitudeV)&&amplitudeV>=0&&MODES.includes(mode)&&Number.isInteger(intervals)&&intervals>0))throw Error('Invalid current drive');
 const end=dyn.t+seconds,phaseStep=2*Math.PI/intervals,omega=2*Math.PI*frequencyHz;
 // Resolve relaxation and land on each digitizer aperture boundary. Splitting a
 // wait neither resets the oscillator nor reinitializes the domain population.
 while(end-dyn.t>1e-12){
  const tick=Math.floor(dyn.drivePhase/phaseStep+1e-8)+1;
  const edge=tick*phaseStep;
  const dt=Math.min(end-dyn.t,material.tau/12,(edge-dyn.drivePhase)/omega);
  const previous={t:dyn.t,sampleV:dyn.sampleV,phase:dyn.drivePhase};
  dyn.drivePhase+=omega*dt;
  const sine=Math.sin(dyn.drivePhase);
  const voltage=mode==='sine'?amplitudeV*(Math.abs(sine)<1e-12?0:sine):mode==='dc+'?amplitudeV:-amplitudeV;
  currentStep(dyn,material,specimen,voltage,dt);
  const atEdge=Math.abs(dyn.drivePhase-edge)<1e-9;
  onStep(dyn,previous,atEdge?tick:null);
 }
 return dyn;
}

// Integrate-and-dump ADC: point j>0 is the mean current in (j-1,j],
// X is the endpoint voltage. Never consult polarization or an internal charge.
// The user-supplied leakage comes from two DC readings. Cycle-mean rejection
// fixes only charge drift; an INDEPENDENT Q0 must set the integration constant.
export function integrateCurrent(points,{dt,transimpedanceOhm,divider,conductanceNS=0,closed=false,qZeroUC=0}) {
 if(!(points.length>=2&&dt>0&&transimpedanceOhm>0&&divider>0))throw Error('Incomplete current record');
 const q=[0];
 for(let j=1;j<points.length;j++){
  const voltage=divider*(points[j-1].X+points[j].X)/2;
  const current=points[j].U/transimpedanceOhm-conductanceNS*1e-9*voltage;
  q.push(q[j-1]+1e6*dt*current);
 }
 const driftUC=q.at(-1),duration=dt*(points.length-1);
 const biasUA=closed?driftUC/duration:0;
 return {driftUC,biasUA,charge:q.map((value,j)=>value-biasUA*j*dt+qZeroUC)};
}
