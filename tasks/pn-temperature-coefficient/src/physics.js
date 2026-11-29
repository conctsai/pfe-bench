import {G,M,mechanicalModel,sweptBounds,signedBoxOverlap} from './geometry.js';
import {compensatorReading,DIVIDER_CAL} from './null-meter.js';
export const kEV=8.617333262145e-5; // kB/q, V/K; activation energy is in eV
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const quantize=(x,q)=>Number((Math.round(x/q)*q).toFixed(9));

// NIST ITS-90 Type E (NiCr/CuNi), 0..1000 C reference function in mV.
// Fixture calibration, independent of all device/target RNG draws. The high-Z
// sense loop carries negligible current; its EMF is NOT diode heating power.
const typeE=Object.freeze([0,0.586655087100e-1,0.450322755820e-4,
 0.289084072120e-7,-0.330568966520e-9,0.650244032700e-12,
 -0.191974955040e-15,-0.125366004970e-17,0.214892175690e-20,
 -0.143880417820e-23,0.359608994810e-27]);
export const senseColdC=24, senseInputOhm=1e14;
export function typeEReferenceMV(C) {
 let value=typeE.at(-1);
 for(let n=typeE.length-2;n>=0;n--)value=value*C+typeE[n];
 return value;
}
export function thermoelectricMV(hotC,coldC=senseColdC) {
 return typeEReferenceMV(hotC)-typeEReferenceMV(coldC);
}

export function saturationA(T,p) {
 return p.IsA*Math.pow(T/G.referenceK,p.exponent)*
  Math.exp(-p.activationEV/kEV*(1/T-1/G.referenceK));
}
export function forwardV(I,T,p) {
 const R=p.seriesOhm*(1+p.alpha*(T-G.referenceK));
 return p.ideality*kEV*T*Math.log1p(I/saturationA(T,p))+I*R;
}
export function slopeVK(I,T,p) {
 const Is=saturationA(T,p), L=Math.log1p(I/Is);
 const dlogIs=p.exponent/T+p.activationEV/(kEV*T*T);
 return p.ideality*kEV*(L-T*I/(I+Is)*dlogIs)+I*p.seriesOhm*p.alpha;
}
export function equilibriumV(I,sensorK,p) {
 let T=sensorK;
 for(let i=0;i<12;i++) T=sensorK+p.thermalResistance*I*forwardV(I,T,p);
 return forwardV(I,T,p);
}
export function coefficientMVK(I,sensorK,p) {
 const V=equilibriumV(I,sensorK,p);
 const d=slopeVK(I,sensorK+p.thermalResistance*I*V,p);
 return 1000*d/(1-p.thermalResistance*I*d);
}
export function compliantCurrent(requestA,T,p) {
 if(forwardV(requestA,T,p)<=G.complianceV)return requestA;
 let lo=0,hi=requestA;
 for(let n=0;n<45;n++) {
  const mid=(lo+hi)/2;
  if(forwardV(mid,T,p)>G.complianceV)hi=mid;else lo=mid;
 }
 return (lo+hi)/2;
}

// External immersed NTC bypass. These fixture constants do not enter the
// unchanged diode target law or consume its RNG sequence.
export function ntcResistanceOhm(beadC) {
 return G.bypass.r25Ohm*Math.exp(G.bypass.betaK*(1/(beadC+273.15)-1/298.15));
}
export function parallelState(forceA,junctionK,beadC,p) {
 const resistanceOhm=ntcResistanceOhm(beadC),total=Math.max(0,forceA);
 if(total===0)return {diodeA:0,voltageV:0,shuntA:0,resistanceOhm};
 const Is=saturationA(junctionK,p),A=p.ideality*kEV*junctionK;
 const series=p.seriesOhm*(1+p.alpha*(junctionK-G.referenceK));
 const voltage=I=>A*Math.log1p(I/Is)+I*series;
 let lo=0,hi=total;
 for(let n=0;n<50;n++) {
  const mid=(lo+hi)/2;
  if(mid+voltage(mid)/resistanceOhm>total)hi=mid;else lo=mid;
 }
 const diodeA=(lo+hi)/2,voltageV=voltage(diodeA);
 return {diodeA,voltageV,shuntA:voltageV/resistanceOhm,resistanceOhm};
}
export function equilibriumSource(forceA,bathK,p) {
 let junctionK=bathK,beadC=bathK-273.15,actualA=forceA,branch;
 for(let n=0;n<24;n++) {
  const R=ntcResistanceOhm(beadC);
  actualA=Math.min(forceA,compliantCurrent(forceA,junctionK,p)+G.complianceV/R);
  branch=parallelState(actualA,junctionK,beadC,p);
  junctionK=bathK+p.thermalResistance*branch.diodeA*branch.voltageV;
  beadC=bathK-273.15+branch.voltageV**2/(R*G.bypass.dissipationWK);
 }
 branch=parallelState(actualA,junctionK,beadC,p);
 return {...branch,currentA:actualA,junctionC:junctionK-273.15,shuntC:beadC};
}

// Saturated thermostat, separate bath / diode / Pt100 / NTC time constants.
// CurrentA is total FORCE current; only the diode branch heats D1.
// The meter and current servo retain their original finite response times.
export function evolve(s,seconds,p) {
 if(seconds===0)return;
 const thermal=G.layouts[s.variant].thermal;
 const N=Math.ceil(seconds/.2),dt=seconds/N;
 let y=[s.bathC,s.sensorC,s.junctionC,s.shuntC??s.bathC,s.currentA,s.meterMV];
 const f=([b,t,j,bead,I,V])=>{
  const branch=parallelState(I,j+273.15,bead,p),v=branch.voltageV,R=branch.resistanceOhm;
  const request=s.power?s.currentMA/1000:0;
  const limited=Math.min(request,compliantCurrent(request,j+273.15,p)+G.complianceV/R);
  // The controller compares SET with its real two-wire RTD indication.
  const controlError=s.temperatureC-rtdIndicatedC(b,b);
  return [clamp(controlError/thermal.tau,-thermal.maxRate,thermal.maxRate),
   (b-t)/p.sensorTau,
   (b+p.thermalResistance*branch.diodeA*v-j)/p.junctionTau,
   (b+v*v/(R*G.bypass.dissipationWK)-bead)/G.bypass.tauS,
   (limited-I)/G.sourceTauS,
   ((s.inputMode===1?0:s.inputMode===2?DIVIDER_CAL.standardMV:1000*v+thermoelectricMV(j))-V)/G.meterTauS];
 };
 const shift=(a,b,h)=>a.map((v,i)=>v+h*b[i]);
 for(let n=0;n<N;n++) {
  const a=f(y),b=f(shift(y,a,dt/2)),c=f(shift(y,b,dt/2)),d=f(shift(y,c,dt));
  y=y.map((v,i)=>v+dt*(a[i]+2*b[i]+2*c[i]+d[i])/6);
 }
 [s.bathC,s.sensorC,s.junctionC,s.shuntC,s.currentA,s.meterMV]=y;
 const branch=parallelState(s.currentA,s.junctionC+273.15,s.shuntC,p);
 // Internal diagnostics only; neither field is returned to the reference.
 s.forceMV=1000*branch.voltageV;s.diodeA=branch.diodeA;
}

// IEC 60751 positive-temperature Pt100 law and a real immersed copper loop.
// This measurement circuit does not change the diode target or consume RNG.
export const RTD=Object.freeze({r0:100,A:.0039083,B:-5.775e-7,lead20Ohm:2.2,alphaCu:.00393});
export const rtdElementOhm=C=>RTD.r0*(1+RTD.A*C+RTD.B*C*C);
export const rtdLeadOhm=C=>RTD.lead20Ohm*(1+RTD.alphaCu*(C-20));
export function rtdInverseC(R) {
 const a=RTD.r0*RTD.B,b=RTD.r0*RTD.A,c=RTD.r0-R;
 return -2*c/(b+Math.sqrt(b*b-4*a*c));
}
export function rtdIndicatedC(elementC,leadC) {
 return rtdInverseC(rtdElementOhm(elementC)+rtdLeadOhm(leadC));
}
// Fixed factory certificate, rounded exactly as printed. No device parameters
// or target values enter this calibration of the temperature readout chain.
export const RTD_CAL=Object.freeze({
 ind35C:quantize(rtdIndicatedC(35,35),G.resolution.temperatureC),
 ind40C:quantize(rtdIndicatedC(40,40),G.resolution.temperatureC),
 ind45C:quantize(rtdIndicatedC(45,45),G.resolution.temperatureC)
});

// Internal native display channels. True element/bath temperatures stay in the
// physical state; the visible channels are the nominal two-wire indications.
export function meterReading(s) {
 const q=G.resolution,bath=rtdIndicatedC(s.bathC,s.bathC);
 const probe=rtdIndicatedC(s.sensorC,s.bathC),error=s.temperatureC-bath;
 const stable=Math.abs(error)<.015&&Math.abs(bath-probe)<.015;
 return {
  // Direct voltage remains an internal diagnostic, never the public facade.
  voltageMV:quantize(s.meterMV,q.voltageMV),
  ...compensatorReading(s.meterMV,s.referenceMV??0,s.sensitivity??0,s.inputMode??0),
  currentMA:quantize(s.currentA*1000,q.currentMA),
  probeC:quantize(probe,q.temperatureC),bathC:quantize(bath,q.temperatureC),
  setC:quantize(s.temperatureC,G.temperature.quantum),
  setMA:quantize(s.currentMA,G.current.quantum),
  power:s.power,stable,regulation:s.power?((s.forceMV??s.meterMV)>=1999?'CV':'CC'):'OFF',
  bathMode:Math.abs(error)<.015?'HOLD':error>0?'HEAT':'COOL'
 };
}

// Fixed lead/support clearance is a separate obligation from moving-part travel.
// End-to-end conductor joints and sheath/clamp attachments are intentional;
// NO RTD extension has an intentional termination in a support solid.
export function fixedLeadSupportReport(fixed) {
 const leads=fixed.filter(p=>p.role==='rtd-lead'),supports=fixed.filter(p=>p.role==='probe-support');
 const pairs=[];let maximum=-Infinity,witness=null;
 for(const lead of leads)for(const support of supports) {
  let overlap=signedBoxOverlap(lead.bounds,support.bounds);
  if(overlap>0&&lead.triangles)
   overlap=Math.max(...lead.triangles.map(t=>signedBoxOverlap(t,support.bounds)));
  pairs.push({lead:lead.name,support:support.name,overlap_mm:overlap});
  if(overlap>maximum){maximum=overlap;witness=[lead.name,support.name];}
 }
 return {checked_leads:leads.length,checked_supports:supports.length,checked_pairs:pairs.length,
  max_signed_overlap_mm:pairs.length?maximum:0,witness,pass:maximum<M.releaseMM,pairs};
}

// Mechanical certificate from actual mesh evidence. Swept cylinders/boxes are
// conservative supersets for EVERY angle, not just the sampled end poses.
export function physicsReport(variant,evidence) {
 const model=mechanicalModel(variant),motions=Object.values(model.parts).filter(p=>p.motion);
 let maximum=-Infinity,witness=null,pairs=0;
 const consider=(value,a,b)=>{pairs++;if(value>maximum){maximum=value;witness=[a,b];}};
 const movers=motions.map(p=>{
  const e=evidence.parts[p.id],actual={...p,center:e.baseCenter};
  return {part:p,evidence:e,bounds:sweptBounds(actual,e.radiusZ,e.min[2],e.max[2])};
 });
 for(const a of movers)for(const b of evidence.fixed) {
  let signed=signedBoxOverlap(a.bounds,b.bounds);
  if(b.annulus) {
   const [x,y]=a.evidence.baseCenter,[bx,by]=b.annulus.center;
   const d=Math.hypot(x-bx,y-by),r=a.evidence.radiusZ;
   const holeGap=b.annulus.innerApothem-d-r;
   const outsideGap=d-r-b.annulus.outerRadius;
   const axialGap=Math.max(b.bounds.min[2]-a.bounds.max[2],a.bounds.min[2]-b.bounds.max[2]);
   signed=-Math.max(holeGap,outsideGap,axialGap);
  } else if(b.triangles&&signed>0) {
   // Cable bounding boxes contain much empty space. Its actual tube surface
   // triangles provide a tighter conservative separation certificate.
   signed=Math.max(...b.triangles.map(t=>signedBoxOverlap(a.bounds,t)));
  }
  consider(signed,a.part.id,b.name);
 }
 for(let i=0;i<movers.length;i++)for(let j=i+1;j<movers.length;j++)
  consider(signedBoxOverlap(movers[i].bounds,movers[j].bounds),movers[i].part.id,movers[j].part.id);
 const fixedRouting=fixedLeadSupportReport(evidence.fixed);
 for(const pair of fixedRouting.pairs)consider(pair.overlap_mm,pair.lead,pair.support);
 const {pairs:fixedPairDetails,...fixedLeadSupport}=fixedRouting;
 const magnitude=Math.max(0,maximum),meshError=evidence.meshErrorMM;
 const release=magnitude<M.releaseMM&&meshError<M.releaseMM&&fixedRouting.pass;
 return {
  units:'mm',release_gate_mm:M.releaseMM,fixed_lead_support:fixedLeadSupport,
  max_signed_overlap_mm:maximum,max_signed_overlap_magnitude_mm:magnitude,
  max_mesh_geometry_error_mm:meshError,release_pass:release,witness,
  checked_pairs:pairs,checked_fixed_meshes:evidence.fixed.length,
  checked_vertices:evidence.vertices,extreme_pose_checks:evidence.poseChecks,
  trajectory:motions.map(p=>({part:p.id,range:[p.motion.min,p.motion.max],unit:p.motion.unit,
   settings:p.motion.setting??null,continuous:true,
   proof:p.motion.type==='rotation'?'maximum vertex radius and axial extent over the full angular sweep':'full axial interval including both stroke limits'})),
  convention:'Positive signed overlap means penetration; negative means separation. Magnitude = max(0, signed maximum). Tangency to the vessel floor is included.',
  method:'Conservative whole-trajectory envelopes from actual mesh vertices; annular apertures use actual polygon apothems; cable surface triangle bounds refine their empty bounding boxes.',
  scope:'All seven moving assemblies against each other and all fixed rigid meshes; every tagged RTD conductor against the crossbar, clamps and support posts. Intentional electrical endpoint joints and sheath/clamp attachments are excluded, but no RTD lead/support pair is exempt. Other fixed-fixed joints, fluid and printed labels are outside this certificate.'
 };
}
