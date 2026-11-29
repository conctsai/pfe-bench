import {G} from './geometry.js';

// Numerical integral of ONLY the printed optical/current/receiver calibration.
// This is a calculator operation on a trial sinusoidal amplitude, not a world
// trace or a mechanical simulation. No sensor/world/private parameter import.
const nodes=[.0950125098376374,.281603550779259,.458016777657227,.617876244402644,
 .755404408355003,.865631202387832,.944575023073233,.989400934991650];
const weights=[.189450610455069,.182603415044924,.169156519395003,.149595988816577,
 .124628971255534,.095158511682493,.062253523938648,.027152459411754];
export function logHarmonics(amplitude,channel,count=7) {
 if(amplitude<=0)return Array(count).fill(0);
 const e=G.encoder,r=e.receivers[channel],width=channel==='A'?e.apertureA_Deg:e.apertureB_Deg;
 const shift=channel==='A'?0:e.separationDeg/e.periods,knots=[0,amplitude];
 // Subdivide at real geometric transitions and at current decades. This
 // resolves the log curvature near dark edges without invented observations.
 for(let n=-1;n<=Math.ceil(amplitude/e.pitchDeg)+1;n++) {
  const centre=n*e.pitchDeg+shift;
  for(const F of [0,.0001,.001,.01,.1,.5,1]) {
   const d=(e.brightWidthDeg+width)/2-width*F;
   for(const angle of [centre-d,centre+d])if(angle>0&&angle<amplitude)knots.push(angle);
  }
 }
 const phases=[...new Set(knots)].sort((a,b)=>a-b).map(x=>Math.asin(x/amplitude));
 const result=Array(count).fill(0);
 function add(u,weight) {
  const theta=amplitude*Math.sin(u)-shift;
  // Independent interval/stripe intersection rather than importing sensor.js.
  let area=0;
  for(let n=Math.floor(theta/e.pitchDeg)-1;n<=Math.floor(theta/e.pitchDeg)+1;n++) {
   const a=n*e.pitchDeg-e.brightWidthDeg/2,b=n*e.pitchDeg+e.brightWidthDeg/2;
   area+=Math.max(0,Math.min(theta+width/2,b)-Math.max(theta-width/2,a));
  }
  const fraction=Math.max(0,Math.min(1,area/width));
  // Slope is printed to six decimal places; do not use extra calibration digits.
  const slope=Number(r.slopeVPerDecade.toFixed(6));
  const voltage=slope*Math.log10(1+(r.brightMicroamp/r.darkMicroamp-1)*fraction);
  // cos(k*x) recurrence is algebraically identical to evaluating each cosine.
  // This factors repeated transcendental work in the public calibration integral.
  const c=Math.cos(2*u),scale=weight*voltage*4/Math.PI;
  let previous=1,current=c;
  for(let k=1;k<=count;k++) {
   result[k-1]+=scale*current;
   const next=2*c*current-previous;previous=current;current=next;
  }
 }
 for(let i=1;i<phases.length;i++) {
  const mid=(phases[i]+phases[i-1])/2,half=(phases[i]-phases[i-1])/2;
  for(let j=0;j<nodes.length;j++) {
   add(mid-half*nodes[j],half*weights[j]);add(mid+half*nodes[j],half*weights[j]);
  }
 }
 return result;
}
