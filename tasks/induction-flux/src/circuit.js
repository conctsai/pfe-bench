import {cascadeStep,clamp} from './physics.js';

// Voltage-driven motor, including its series shunt/contact and back-emf.
export function motorStep(memory,requestedA,velocityMMS,dt,returnOhm,shuntOhm=.39) {
 const R=24+shuntOhm+returnOhm,L=.08,K=.35;
 const command=requestedA+(memory.command-requestedA)*Math.exp(-dt/.025);
 const backEMF=K*velocityMMS/1000,voltage=clamp(R*command+backEMF,-12,12);
 const steady=(voltage-backEMF)/R,tau=L/R,e=Math.exp(-dt/tau);
 const averageA=steady+(memory.current-steady)*tau*(1-e)/dt;
 return {command,current:steady+(memory.current-steady)*e,voltage,averageA,
  witnessMV:1000*shuntOhm*averageA};
}

// Reciprocal primary/secondary RL equations, integrated by implicit midpoint.
export function mutualStep(memory,voltage,emf,dt,secondaryOhm,secondaryH) {
 const L1=2,M=.1,R1=12,L2=secondaryH+.03,R2=secondaryOhm+.6;
 const a=L1/dt+R1/2,b=M/dt,d=L2/dt+R2/2;
 const p=(L1/dt-R1/2)*memory.primary+b*memory.secondary+voltage;
 const q=b*memory.primary+(L2/dt-R2/2)*memory.secondary+emf;
 const det=a*d-b*b,primary=(p*d-b*q)/det,secondary=(a*q-b*p)/det;
 return {primary,secondary,primaryArea:(primary+memory.primary)*dt/2,
  secondaryArea:(secondary+memory.secondary)*dt/2};
}

// Antiparallel junctions shunt the sensing resistor. Voltages are in mV.
export function diodeTap(inputMV, positiveMV, negativeMV, scaleMV=26) {
 let lo=Math.min(inputMV,0),hi=Math.max(inputMV,0);
 for(let j=0;j<48;j++) {
  const v=(lo+hi)/2;
  const residual=v+positiveMV*Math.expm1(v/scaleMV)-
   negativeMV*Math.expm1(-v/scaleMV)-inputMV;
  if(residual>0)hi=v;else lo=v;
 }
 return (lo+hi)/2;
}

export function undoTap(displayMV,biasMV,calibration,scaleMV=26) {
 if(calibration.outputScaleMV!==undefined) {
  const z=displayMV-biasMV;
  return calibration.inverseGain*z+
   calibration.positiveMV*Math.expm1(z/calibration.outputScaleMV)-
   calibration.negativeMV*Math.expm1(-z/calibration.outputScaleMV);
 }
 const v=(displayMV-biasMV)/calibration.gain;
 return v+calibration.positiveMV*Math.expm1(v/scaleMV)-
  calibration.negativeMV*Math.expm1(-v/scaleMV);
}

function solve3(a,b) {
 const m=a.map((row,i)=>[...row,b[i]]);
 for(let j=0;j<3;j++) {
  let pivot=j;
  for(let i=j+1;i<3;i++)if(Math.abs(m[i][j])>Math.abs(m[pivot][j]))pivot=i;
  [m[j],m[pivot]]=[m[pivot],m[j]];
  if(Math.abs(m[j][j])<1e-14)throw Error('Reference voltages are degenerate');
  const scale=m[j][j];for(let k=j;k<4;k++)m[j][k]/=scale;
  for(let i=0;i<3;i++)if(i!==j) {
   const factor=m[i][j];for(let k=j;k<4;k++)m[i][k]-=factor*m[j][k];
  }
 }
 return m.map(row=>row[3]);
}

// All four transfer coefficients are estimated from rounded signed standards.
export function calibrateUnknownTap(rows) {
 function at(outputScaleMV) {
  const a=Array.from({length:3},()=>[0,0,0]),b=[0,0,0];
  for(const row of rows) {
   const z=row.voltageMV-row.biasMV;
   const x=[z,Math.expm1(z/outputScaleMV),-Math.expm1(-z/outputScaleMV)];
   for(let i=0;i<3;i++) {
    b[i]+=x[i]*row.referenceMV;
    for(let j=0;j<3;j++)a[i][j]+=x[i]*x[j];
   }
  }
  const [inverseGain,positiveMV,negativeMV]=solve3(a,b);
  const calibration={inverseGain,positiveMV,negativeMV,outputScaleMV};
  const error=rows.reduce((sum,row)=>sum+
   (undoTap(row.voltageMV,row.biasMV,calibration)-row.referenceMV)**2,0);
  return {calibration,error};
 }
 let lo=10,hi=100;
 for(let j=0;j<80;j++) {
  const a=lo+(hi-lo)/3,b=hi-(hi-lo)/3;
  if(at(a).error<at(b).error)hi=b;else lo=a;
 }
 const fit=at((lo+hi)/2);
 if(fit.error>.1||fit.calibration.inverseGain<=0||
  fit.calibration.positiveMV<=0||fit.calibration.negativeMV<=0)
  throw Error('Signed reference readings are inconsistent');
 return fit.calibration;
}

export function voltageMoment(points) {
 let moment=0;
 const center=(points[0].timeS+points.at(-1).timeS)/2;
 for(let j=1;j<points.length;j++) {
  const p=points[j-1],q=points[j],dt=q.timeS-p.timeS;
  // Integrate the linearly interpolated voltage, with zero constant-offset weight.
  moment+=dt*((p.timeS-center)*(2*p.voltageMV+q.voltageMV)+
   (q.timeS-center)*(p.voltageMV+2*q.voltageMV))/6;
 }
 return moment;
}

export function fitDecay(points,startS,tauS=null) {
 const tail=points.filter(p=>p.timeS>=startS);
 const t0=tail[0].timeS;
 function at(tau) {
  let sx=0,sy=0,sxx=0,sxy=0;
  for(const p of tail) {
   const x=Math.exp(-(p.timeS-t0)/tau);
   sx+=x;sy+=p.voltageMV;sxx+=x*x;sxy+=x*p.voltageMV;
  }
  const amplitudeMV=(sxy-sx*sy/tail.length)/(sxx-sx*sx/tail.length);
  const baselineMV=(sy-amplitudeMV*sx)/tail.length;
  const error=tail.reduce((sum,p)=>sum+(p.voltageMV-baselineMV-
   amplitudeMV*Math.exp(-(p.timeS-t0)/tau))**2,0);
  return {tauS:tau,amplitudeMV,baselineMV,timeS:t0,error};
 }
 if(tauS!==null)return at(tauS);
 let lo=.2,hi=10;
 for(let j=0;j<80;j++) {
  const a=lo+(hi-lo)/3,b=hi-(hi-lo)/3;
  if(at(a).error<at(b).error)hi=b;else lo=a;
 }
 return at((lo+hi)/2);
}

export function decayingMoment(points,tailS,tauS) {
 const decay=fitDecay(points,tailS,tauS);
 const head=points.filter(p=>p.timeS<=decay.timeS);
 const center=(head[0].timeS+head.at(-1).timeS)/2;
 return {moment:voltageMoment(head)+
  decay.amplitudeMV*decay.tauS*(decay.timeS-center+decay.tauS),decay};
}

// The blocking capacitor precedes two buffered passive RC sections.
export function acPathStep(memory,inputMV,dt,tauH,tau1,tau2) {
 const e=Math.exp(-dt/tauH),transient=inputMV-memory.capacitor;
 const h0=memory.first,h1=memory.second;
 const a=transient*tauH/(tauH-tau1),b=h0-a;
 const ch=a*tauH/(tauH-tau2),c1=b*tau1/(tau1-tau2),c2=h1-ch-c1;
 const eh=e,e1=Math.exp(-dt/tau1),e2=Math.exp(-dt/tau2);
 return {
  capacitor:inputMV-transient*eh,
  first:a*eh+b*e1,
  second:ch*eh+c1*e1+c2*e2,
  area:ch*tauH*(1-eh)+c1*tau1*(1-e1)+c2*tau2*(1-e2)
 };
}

export function dcPathStep(memory,inputMV,dt,tau1,tau2) {
 const s=cascadeStep(memory.first,memory.second,inputMV,dt,tau1,tau2);
 return {...memory,first:s.first,second:s.output,area:s.area};
}

// Finite-window inverse of H(s)=s*tauH/((1+s*tauH)(1+s*tau1)(1+s*tau2)).
// Includes the measured endpoint state, rather than discarding the decay tail.
export function recoverArea(points,tauH,tau1,tau2) {
 if(points.length<5)throw Error('Insufficient manual voltage readings');
 const t0=points[0].timeS,T=points.at(-1).timeS-t0;
 let area=0,moment=0;
 for(let j=1;j<points.length;j++) {
  const p=points[j-1],q=points[j],dt=q.timeS-p.timeS;
  area+=dt*(p.voltageMV+q.voltageMV)/2;
  moment+=dt*((T-p.timeS+t0)*p.voltageMV+(T-q.timeS+t0)*q.voltageMV)/2;
 }
 const p0=points[0],p1=points[1],q0=points.at(-2),q1=points.at(-1);
 const slope0=(p1.voltageMV-p0.voltageMV)/(p1.timeS-p0.timeS);
 const slope1=(q1.voltageMV-q0.voltageMV)/(q1.timeS-q0.timeS);
 const sum=tau1+tau2,product=tau1*tau2;
 return area+moment/tauH+
  sum*(q1.voltageMV-p0.voltageMV+(area-T*p0.voltageMV)/tauH)+
  product*(slope1-slope0+(q1.voltageMV-p0.voltageMV-T*slope0)/tauH);
}

function linearJunctions(rows,gain,scaleMV) {
 let aa=0,ab=0,bb=0,ay=0,by=0;
 for(const r of rows) {
  const v=(r.voltageMV-r.biasMV)/gain;
  const a=Math.expm1(v/scaleMV),b=-Math.expm1(-v/scaleMV),y=r.referenceMV-v;
  aa+=a*a;ab+=a*b;bb+=b*b;ay+=a*y;by+=b*y;
 }
 const det=aa*bb-ab*ab;
 if(Math.abs(det)<1e-12)throw Error('Reference voltages do not identify the junctions');
 const positiveMV=(ay*bb-by*ab)/det,negativeMV=(by*aa-ay*ab)/det;
 const calibration={gain,positiveMV,negativeMV};
 const error=rows.reduce((s,r)=>s+(undoTap(r.voltageMV,r.biasMV,calibration,scaleMV)-r.referenceMV)**2,0);
 return {calibration,error};
}

export function calibrateTap(rows,scaleMV=26) {
 let lo=.5,hi=3;
 for(let j=0;j<90;j++) {
  const a=lo+(hi-lo)/3,b=hi-(hi-lo)/3;
  if(linearJunctions(rows,a,scaleMV).error<linearJunctions(rows,b,scaleMV).error)hi=b;
  else lo=a;
 }
 const fit=linearJunctions(rows,(lo+hi)/2,scaleMV);
 if(fit.calibration.positiveMV<=0||fit.calibration.negativeMV<=0||fit.error>.02)
  throw Error('Signed electrical reference measurements are inconsistent');
 return fit.calibration;
}

// Bounded, reproducible aperture noise; independent of wait partition and read count.
export function apertureNoise(index,channel,seed,amplitude=.012) {
 let n=(Math.imul(index+1,0x45d9f3b)^Math.imul(channel+1,0x27d4eb2d)^seed)>>>0;
 n=Math.imul(n^(n>>>16),0x45d9f3b)>>>0;n=Math.imul(n^(n>>>16),0x45d9f3b)>>>0;
 return amplitude*(2*((n^(n>>>16))>>>0)/4294967296-1);
}
