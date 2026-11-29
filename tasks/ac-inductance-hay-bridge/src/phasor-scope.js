import {P} from './phasor-geometry.js';
import {clamp,round} from './phasor-physics.js';

function solve3(matrix,rhs) {
 const a=matrix.map((row,i)=>[...row,rhs[i]]);
 for(let k=0;k<3;k++) {
  let pivot=k;
  for(let i=k+1;i<3;i++)if(Math.abs(a[i][k])>Math.abs(a[pivot][k]))pivot=i;
  [a[k],a[pivot]]=[a[pivot],a[k]];
  const d=a[k][k];if(Math.abs(d)<1e-12)return null;
  for(let j=k;j<4;j++)a[k][j]/=d;
  for(let i=0;i<3;i++)if(i!==k) {
   const q=a[i][k];for(let j=k;j<4;j++)a[i][j]-=q*a[k][j];
  }
 }
 return a.map(row=>row[3]);
}

// Ordinary scope SINE-FIT measurements, exclusively from ADC samples/timestamps.
// Fit offset too, so a non-integral number of periods does not bias the RMS.
export function sineFit(samples,dt,f) {
 const n=samples.length, sums=[0,0,0,0,0,0,0,0];
 const basis=[];
 for(let i=0;i<n;i++) {
  const a=2*Math.PI*f*(i-(n-1)/2)*dt, s=Math.sin(a),c=Math.cos(a),v=samples[i];
  basis.push([s,c]);
  sums[0]+=s;sums[1]+=c;sums[2]+=s*s;sums[3]+=c*c;sums[4]+=s*c;
  sums[5]+=v;sums[6]+=v*s;sums[7]+=v*c;
 }
 const [s,c,ss,cc,sc,y,ys,yc]=sums;
 const fit=solve3([[n,s,c],[s,ss,sc],[c,sc,cc]],[y,ys,yc]);
 if(!fit)return {error:Infinity,rms:0,phase:0};
 const [dc,b,a]=fit;
 let error=0;
 for(let i=0;i<n;i++)error+=(samples[i]-dc-b*basis[i][0]-a*basis[i][1])**2;
 return {rms:Math.hypot(a,b)/Math.SQRT2,phase:Math.atan2(a,b),dc,error:error/n};
}

export function measureRecord(values,dt,clipped,vdiv) {
 const invalid=reason=>({valid:false,reason,frequencyHz:null,rmsV:[null,null],lagUS:null,phaseDeg:null});
 if(clipped.some(Boolean))return invalid('CLIP: increase V/div');
 if(values[0].length<64)return invalid('ACQUIRING');
 const crossings=[],x=values[0];
 for(let i=1;i<x.length;i++)if(x[i-1]<=0&&x[i]>0)
  crossings.push((i-1-x[i-1]/(x[i]-x[i-1]))*dt);
 if(crossings.length<2)return invalid('Need two rising crossings');
 const estimate=(crossings.length-1)/(crossings.at(-1)-crossings[0]);
 if(!(estimate>0&&estimate<1/(4*dt)))return invalid('Undersampled');
 // Refine the zero-crossing estimate by minimizing measured residual energy.
 // No generator setting, circuit impedance, specimen or verifier is consulted.
 let lo=estimate*.97,hi=estimate*1.03;
 const g=(Math.sqrt(5)-1)/2;
 let a=hi-g*(hi-lo),b=lo+g*(hi-lo);
 let fa=sineFit(x,dt,a).error,fb=sineFit(x,dt,b).error;
 for(let j=0;j<27;j++) {
  if(fa<fb) {hi=b;b=a;fb=fa;a=hi-g*(hi-lo);fa=sineFit(x,dt,a).error;}
  else {lo=a;a=b;fa=fb;b=lo+g*(hi-lo);fb=sineFit(x,dt,b).error;}
 }
 const f=(lo+hi)/2, fits=values.map(v=>sineFit(v,dt,f));
 if(fits.some((q,ch)=>q.rms<32*8*vdiv[ch]/2**P.adcBits))return invalid('LOW: decrease V/div');
 if(fits.some(q=>Math.sqrt(q.error)>q.rms*.002))return invalid('TRANSIENT / non-sinusoidal');
 const phase=Math.atan2(Math.sin(fits[0].phase-fits[1].phase),Math.cos(fits[0].phase-fits[1].phase));
 return {valid:true,reason:'SINE FIT',frequencyHz:round(f,.01),
  rmsV:fits.map(q=>round(q.rms,.0001)),lagUS:round(phase/(2*Math.PI*f)*1e6,.01),
  phaseDeg:round(-phase*180/Math.PI,.01)};
}

function latestTrigger(circuit,first,last) {
 // Analog CH1 rising-zero trigger. The search uses the physical vertical output,
 // not the generator phase. Audio range bounds permit a 125 us bracketing step.
 let b=last,vb=circuit.at(b).channels[0];
 const lower=Math.max(first,last-.011);
 while(b>lower) {
  let a=Math.max(lower,b-.000125),va=circuit.at(a).channels[0];
  if(va<=0&&vb>1e-8) {
   for(let k=0;k<25;k++) {
    const m=(a+b)/2;
    if(circuit.at(m).channels[0]>0)b=m;else a=m;
   }
   return (a+b)/2;
  }
  b=a;vb=va;
 }
 return null;
}

export function acquire(circuit,t,armedAt,settings) {
 const timeDivUS=P.timeDivUS[settings.timebaseIndex], span=timeDivUS*1e-5;
 const vdiv=[P.voltDiv[settings.ch1Index],P.voltDiv[settings.ch2Index]];
 const dt=Math.ceil(span/(P.recordSamples-1)*P.maxSampleRateHz)/P.maxSampleRateHz;
 const ready=t-armedAt>=span;
 const trigger=ready?latestTrigger(circuit,armedAt+.2*span,t-.8*span):null;
 const start=trigger!==null?trigger-.2*span:ready?t-span:armedAt;
 const end=Math.min(t,start+span),values=[[],[]],clipped=[false,false];
 for(let i=0;i<=Math.floor((end-start)/dt+1e-7);i++) {
  const physical=circuit.at(start+i*dt).channels;
  for(let ch=0;ch<2;ch++) {
   const lsb=8*vdiv[ch]/2**P.adcBits;
   const code=Math.round(physical[ch]/lsb);
   if(code<-(2**(P.adcBits-1))||code>2**(P.adcBits-1)-1)clipped[ch]=true;
   values[ch].push(clamp(code,-(2**(P.adcBits-1)),2**(P.adcBits-1)-1)*lsb);
  }
 }
 return {startS:start,endS:end,spanS:span,dtS:dt,values,vdiv,timeDivUS,
  triggered:trigger!==null,complete:ready,clipped,
  measurement:measureRecord(values,dt,clipped,vdiv)};
}
