// End-sink array only. SI heat equation; material coordinates/strain use mm.
// No seed, target alpha, observation or reference-policy dependency here.
import {clamp} from './physics.js';

export const ARRAY_THERMAL = Object.freeze({
 conductivityWPerMK: 390, heaterEndMm: 40, jacketH: 80, exposedH: 18,
 jacketCapacityJPerK: 560, jacketLossWPerK: .9, heaterMaxW: 180, heaterGain: 25,
 braidAreaMm2: 20, braidLengthMm: 40, jointConductanceWPerK: 2,
 sinkAirWPerK: 1.86,
 // 60 x 50 x 5 mm Al base + seventeen 1 x 50 x 35 mm fins.
 sinkCapacityJPerK: (60*50*5 + 17*1*50*35)*1e-9*2700*900,
 probeContactWPerK: .020, probeAmbientWPerK: .000010, probeCapacityJPerK: .008,
 meshMm: 2, maxStepS: .05,
});

export function manufacturedSensorPositions(L) {
 const a=ARRAY_THERMAL.heaterEndMm;
 return [0,a,a+.2*(L-2*a),L/2,a+.8*(L-2*a),L-a,L].map(Math.round);
}
function check(x, name, positive=false) {
 if(!Number.isFinite(x) || (positive?x<=0:x<0))throw Error('Invalid array '+name);
 return x;
}

// The extra root heat leak terminates in the (ambient-approximated) datum.
// Three 2 mm diameter, 20 mm long glass-ceramic seat pins, k=1.46 W/m/K.
// Its thermal-mechanical approximation is bounded independently below.
export const SEAT_CONDUCTANCE = 3*Math.PI*.001**2*1.46/.020;
// HISTORICAL 522e static-support engineering calculation. It is retained for
// old numerical regression tests, but is NOT used by the dynamic world and
// is NOT a bound or grading condition on the new support material/motion.
export function frameDatumBound() {
 // Historical local-component bound. Rear posts are now low-expansion
 // glass-ceramic, NOT Invar. CTE is a fixed material procurement/design
 // specification |alpha|<=.020 ppm/K over 19..85 C, not a fitted target.
 // No assumption that the slender posts are isothermal with the platen.
 const H=.530,d=.009,k=1.46,cte=.020e-6,delta=66;
 const cross=Math.PI*d*d/4,perimeter=Math.PI*d;
 const exposedArea=(perimeter-d)*H,projectedFacingArea=d*H;
 // Worst guard temperature is the FULL 85 C, not an assumed cold shield.
 // Rear feet span 90 mm in this mode: guard/post gap >=14 mm even at the
 // 35 mm port bands. Air conduction <=.030/.014=2.15 W/m²/K; 6 allows
 // additional natural transfer. Sealed gas ducts and the rear-facing plume
 // baffle exclude an impinging hot jet. Away-facing area has h>=4.
 const gapG=6*projectedFacingArea;
 // Polished outer guard, including its small rating tag: effective eps<=.04,
 // h_rad<=8; F=1 covers the entire circumference, not only its front.
 const radiationG=.04*8*perimeter*H,airG=4*exposedArea;
 const hotG=gapG+radiationG;
 const localPostRiseK=delta*hotG/(hotG+airG);
 const finM=Math.sqrt((hotG+airG)/(H*k*cross));
 const axialConductanceWPerK=k*cross/H;
 // Even ALL heat incident on both posts is allowed to reach the platen.
 // >=.5 m² exposed top/sides at h>=4 (its actual plan area is >.52 m²).
 const tiesG=2*1e-6*1.46/.040;
 const frameLossWPerK=.5*4;
 const baseRiseK=delta*(2*hotG+SEAT_CONDUCTANCE+tiesG+7*.000010)/frameLossWPerK;
 // The original third foot has a 4 mm x 0.2 mm glass-ceramic thermal break.
 const footG=k*Math.PI*.0001**2/.004,footHeatW=footG*delta;
 const seatShiftMm=22*cte*delta;
 const finLength=Math.tanh(finM*H)/finM;
 // Exact uniform-forcing fin integral with a cold base; the base-temperature
 // and tip-flux solutions are then added by linear superposition.
 const postDistributedShiftMm=1000*cte*(H-finLength)*localPostRiseK;
 const postBaseShiftMm=1000*cte*baseRiseK*finLength;
 // For end heat Q/2 at each post, integral excess T dz <=(Q/2)/g_per_length.
 const postFootShiftMm=1000*cte*(footHeatW/2)/((hotG+airG)/H);
 const platenShiftMm=50*cte*baseRiseK,footShiftMm=6*cte*delta;
 // ENTIRE remaining serial path: 12 mm mount at base temperature, 3 mm
 // bearing seat, rear cone (6), riser (12), and hanger drop (18). Treat the
 // latter 39 mm at the full 66 K; no cancellation of their shifts is assumed.
 const serialMountShiftMm=12*cte*baseRiseK+(3+6+12+18)*cte*delta;
 // Baseline expansion's possible vertical projection, h<=1.01 mm.
 const leverBaselineShiftMm=1.01*cte*delta;
 const datumShiftBoundMm=seatShiftMm+postDistributedShiftMm+postBaseShiftMm
  +postFootShiftMm+platenShiftMm+footShiftMm+serialMountShiftMm+leverBaselineShiftMm;
 return {material:'low-expansion glass-ceramic (entire structural datum path)',
  cteBoundPerK:cte,postLengthM:H,postDiameterM:d,postConductivityWPerMK:k,
  perPost:{exposedAreaM2:exposedArea,projectedFacingAreaM2:projectedFacingArea,
   gapWPerK:gapG,radiationWPerK:radiationG,ambientWPerK:airG,
   axialConductanceWPerK,finMInverseM:finM,localRiseBoundK:localPostRiseK},
  frameLossWPerK,baseRiseK,seatShiftMm,postDistributedShiftMm,postBaseShiftMm,
  postFootShiftMm,platenShiftMm,footShiftMm,serialMountShiftMm,leverBaselineShiftMm,datumShiftBoundMm,
  kind:'local post/fin and seat bounds; passive hot surfaces <=85 C; no clipping'};
}

export function makeArrayModel({ambientC,L0mm,radiusMm=5,
 volumetricHeatCapacityJPerM3K, ...options}) {
 if(!Number.isFinite(ambientC) || ambientC>=85)throw Error('Invalid ambient');
 check(L0mm,'length',true);check(radiusMm,'radius',true);
 check(volumetricHeatCapacityJPerM3K,'volumetric capacity',true);
 const p={...ARRAY_THERMAL,...options};
 for(const [k,v] of Object.entries(p))check(v,k,
  ['meshMm','maxStepS','jacketCapacityJPerK','sinkCapacityJPerK','probeCapacityJPerK',
   'conductivityWPerMK','braidLengthMm','jointConductanceWPerK'].includes(k));
 if(L0mm<=2*p.heaterEndMm)throw Error('Empty heated length');
 const positions=manufacturedSensorPositions(L0mm);
 const n=Math.ceil(L0mm/p.meshMm);
 const x=Array.from(new Set([0,L0mm,p.heaterEndMm,L0mm-p.heaterEndMm,
  ...positions,...Array.from({length:n+1},(_,i)=>i*L0mm/n)])).sort((a,b)=>a-b);
 // Collapse numerical coincidences, retaining the exact manufactured marks.
 const nodes=x.filter((v,i)=>!i || v-x[i-1]>1e-8);
 const sensorNodes=positions.map(v=>nodes.findIndex(q=>Math.abs(q-v)<1e-8));
 const area=Math.PI*(radiusMm*.001)**2, perimeter=2*Math.PI*radiusMm*.001;
 const capacity=[],jacketG=[],ambientG=[],widthMm=[],axialG=[];
 for(let i=0;i<nodes.length;i++) {
  const lo=i?(nodes[i-1]+nodes[i])/2:0;
  const hi=i+1<nodes.length?(nodes[i+1]+nodes[i])/2:L0mm;
  const hot=Math.max(0,Math.min(hi,L0mm-p.heaterEndMm)-Math.max(lo,p.heaterEndMm));
  widthMm.push(hi-lo);
  capacity.push(volumetricHeatCapacityJPerM3K*area*(hi-lo)*.001);
  jacketG.push(p.jacketH*perimeter*hot*.001);
  ambientG.push(p.exposedH*(perimeter*(hi-lo-hot)*.001+((i===0||i===nodes.length-1)?area:0)));
  if(i+1<nodes.length)axialG.push(p.conductivityWPerMK*area/((nodes[i+1]-nodes[i])*.001));
 }
 const braidG=p.conductivityWPerMK*p.braidAreaMm2*.001/p.braidLengthMm;
 const linkG=braidG===0?0:1/(1/braidG+2/p.jointConductanceWPerK);
 const seatG=options.seatWPerK??SEAT_CONDUCTANCE;
 ambientG[0]+=seatG;
 return {ambientC,L0mm,radiusMm,volumetricHeatCapacityJPerM3K,p,
  nodes,sensorPositionsMm:positions,sensorNodes,widthMm,capacity,jacketG,ambientG,axialG,
  braidG,linkG,steadyLinkG:linkG===0||p.sinkAirWPerK===0?0:1/(1/linkG+1/p.sinkAirWPerK),
  seatG,cache:new Map()};
}
export function arrayState(m,{bathC,rodC,thermometerC=rodC,sinkC=m.ambientC}) {
 const y={bathC,sinkC,rod:Float64Array.from(m.nodes,()=>rodC),
  probes:Float64Array.from(m.sensorNodes,()=>thermometerC),electricalJ:0,ambientJ:0,
  jacketToRodJ:0,rodToSinkJ:0,rodToProbesJ:0};
 for(const v of [bathC,rodC,thermometerC,sinkC])if(!Number.isFinite(v))throw Error('Invalid array initial temperature');
 return y;
}
export function arrayEnergy(m,y) {
 const Ta=m.ambientC;
 return m.capacity.reduce((e,c,i)=>e+c*(y.rod[i]-Ta),0)
  +m.p.jacketCapacityJPerK*(y.bathC-Ta)+m.p.sinkCapacityJPerK*(y.sinkC-Ta)
  +m.p.probeCapacityJPerK*y.probes.reduce((e,t)=>e+t-Ta,0);
}
export function arrayMeanC(m,y) {
 return m.widthMm.reduce((v,w,i)=>v+w*y.rod[i],0)/m.L0mm;
}
export function arrayStrainIntegral(m,y,referenceC,upToMm=m.L0mm) {
 // Piecewise-linear temperature: trapezoidal weights equal the FV volumes.
 let sum=0;
 for(let i=0;i<m.nodes.length-1 && m.nodes[i]<upToMm;i++) {
  const dx=m.nodes[i+1]-m.nodes[i], span=Math.min(dx,upToMm-m.nodes[i]);
  sum+=span*(y.rod[i]-referenceC)+(y.rod[i+1]-y.rod[i])*span*span/(2*dx);
 }
 return sum; // mm K, multiply by alpha (1/K), never by a displayed temperature.
}
export function arrayHeaterW(m,y,c) {
 return c.power?clamp(m.p.heaterGain*(m.ambientC+c.target01*(85-m.ambientC)-y.bathC),0,m.p.heaterMaxW):0;
}

// Backward Euler with an exact tridiagonal/Schur solve of ALL heat paths.
// Sensor and finite sink states are eliminated algebraically, not reset or
// clamped. The jacket is the remaining scalar Schur complement. Accounting
// uses the same end-of-step fluxes, including saturated regulator power.
function factor(m,h) {
 const key=h.toPrecision(12);
 if(m.cache.has(key))return m.cache.get(key);
 const N=m.nodes.length,p=m.p;
 const ps=p.probeCapacityJPerK/h+p.probeContactWPerK+p.probeAmbientWPerK;
 const ss=p.sinkCapacityJPerK/h+m.linkG+p.sinkAirWPerK;
 const d=Float64Array.from(m.capacity,(c,i)=>c/h+m.jacketG[i]+m.ambientG[i]
  +(i?m.axialG[i-1]:0)+(i+1<N?m.axialG[i]:0));
 for(const i of m.sensorNodes)d[i]+=p.probeContactWPerK-p.probeContactWPerK**2/ps;
 d[0]+=m.linkG-m.linkG**2/ss;
 const mul=new Float64Array(N);
 for(let i=1;i<N;i++){mul[i]=-m.axialG[i-1]/d[i-1];d[i]+=mul[i]*m.axialG[i-1];}
 const solve=rhs=>{
  const v=Float64Array.from(rhs);
  for(let i=1;i<N;i++)v[i]-=mul[i]*v[i-1];
  v[N-1]/=d[N-1];
  for(let i=N-2;i>=0;i--)v[i]=(v[i]+m.axialG[i]*v[i+1])/d[i];
  return v;
 };
 const v=solve(m.jacketG);
 const den=p.jacketCapacityJPerK/h+p.jacketLossWPerK
  +m.jacketG.reduce((a,g,i)=>a+g*(1-v[i]),0);
 const f={ps,ss,solve,v,den};m.cache.set(key,f);
 if(m.cache.size>12)m.cache.delete(m.cache.keys().next().value);
 return f;
}
function step(m,y,c,h) {
 const p=m.p,Ta=m.ambientC,f=factor(m,h),Gc=p.probeContactWPerK;
 const rhs=Float64Array.from(m.capacity,(cap,i)=>cap/h*y.rod[i]+m.ambientG[i]*Ta);
 const sp=Float64Array.from(y.probes,t=>(p.probeCapacityJPerK/h*t+p.probeAmbientWPerK*Ta)/f.ps);
 for(let k=0;k<sp.length;k++)rhs[m.sensorNodes[k]]+=Gc*sp[k];
 const sk=(p.sinkCapacityJPerK/h*y.sinkC+p.sinkAirWPerK*Ta)/f.ss;
 rhs[0]+=m.linkG*sk;
 const u=f.solve(rhs);
 const b=p.jacketCapacityJPerK/h*y.bathC+p.jacketLossWPerK*Ta
  +m.jacketG.reduce((s,g,i)=>s+g*u[i],0);
 const target=Ta+c.target01*(85-Ta);
 let bath=b/f.den;
 if(c.power && bath<target) {
  bath=(b+p.heaterGain*target)/(f.den+p.heaterGain);
  if(p.heaterGain*(target-bath)>p.heaterMaxW)bath=(b+p.heaterMaxW)/f.den;
 }
 const rod=Float64Array.from(u,(t,i)=>t+f.v[i]*bath);
 const probes=Float64Array.from(sp,(t,k)=>t+Gc*rod[m.sensorNodes[k]]/f.ps);
 const sink=sk+m.linkG*rod[0]/f.ss;
 const power=c.power?clamp(p.heaterGain*(target-bath),0,p.heaterMaxW):0;
 const loss=p.jacketLossWPerK*(bath-Ta)+p.sinkAirWPerK*(sink-Ta)
  +m.ambientG.reduce((s,g,i)=>s+g*(rod[i]-Ta),0)
  +probes.reduce((s,t)=>s+p.probeAmbientWPerK*(t-Ta),0);
 return {bathC:bath,sinkC:sink,rod,probes,
  electricalJ:y.electricalJ+h*power,ambientJ:y.ambientJ+h*loss,
  jacketToRodJ:y.jacketToRodJ+h*m.jacketG.reduce((s,g,i)=>s+g*(bath-rod[i]),0),
  rodToSinkJ:y.rodToSinkJ+h*m.linkG*(rod[0]-sink),
  rodToProbesJ:y.rodToProbesJ+h*probes.reduce((s,t,k)=>s+Gc*(rod[m.sensorNodes[k]]-t),0)};
}
export function advanceArray(m,y,c,seconds) {
 check(seconds,'elapsed time');
 const n=Math.ceil(seconds/m.p.maxStepS);
 if(!n)return y;
 const h=seconds/n;
 for(let i=0;i<n;i++) {
  // Resolve the 0.4 s sensor equilibration at a hot start to substantially
  // better than the 0.1 C indication. All masses/fluxes share these substeps;
  // no analytic temperature replacement or energy-free probe update.
  const fast=m.p.probeContactWPerK>0 && y.probes.some((t,k)=>Math.abs(t-y.rod[m.sensorNodes[k]])>1);
  const subdivisions=fast?64:1;
  for(let j=0;j<subdivisions;j++)y=step(m,y,c,h/subdivisions);
 }
 return y;
}
export function arrayDiagnostics(m,y) {
 return {furnaceC:y.bathC,rodC:arrayMeanC(m,y),sinkC:y.sinkC,
  sensorC:Array.from(y.probes),fieldMm:[...m.nodes],fieldC:Array.from(y.rod),
  electricalJ:y.electricalJ,ambientJ:y.ambientJ,storedEnergyJ:arrayEnergy(m,y),
  jacketToRodJ:y.jacketToRodJ,rodToSinkJ:y.rodToSinkJ,rodToProbesJ:y.rodToProbesJ,
  capacitiesJPerK:{rod:m.capacity.reduce((a,b)=>a+b,0),jacket:m.p.jacketCapacityJPerK,
   sink:m.p.sinkCapacityJPerK,probe:m.p.probeCapacityJPerK},
  conductancesWPerK:{braid:m.braidG,eachJoint:m.p.jointConductanceWPerK,
   rodToSink:m.linkG,sinkToAir:m.p.sinkAirWPerK,steadyLink:m.steadyLinkG,seat:m.seatG},
  fixture:frameDatumBound()};
}
