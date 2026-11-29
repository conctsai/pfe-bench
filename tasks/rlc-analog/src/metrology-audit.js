import {at} from './physics.js';

// AUTHOR QA ONLY. The policy and its native returned readings never consume
// these functions or their results. Compare stages after a complete reference;
// do not use a private stage to correct, select, or refine an observation.
const halfSpan=values=>(Math.max(...values)-Math.min(...values))/2;
export function captureSignalAudit(s){
 const c=s.capture;
 if(!c?.points?.length)return {};
 const dense=[];
 for(let j=0;j<=25600;j++)dense.push(at(s,c.start+j*c.window/25600).conditioned2);
 return {capturedAmplitudeV:halfSpan(c.points.map(p=>p[2])),denseAmplitudeV:halfSpan(dense),denseSamples:25601};
}

export function referenceMetrologyAudit(s){
 if(s.phase==='active'||!s.referenceSummary?.metrology)return undefined;
 const readings=s.referenceSummary.readings,extrema=readings.filter(r=>r.kind==='xy-extrema');
 const diagnostics=s.nativeReadoutEvidence?.xy_raster_diagnostics??[];
 if(extrema.length!==10||extrema.some(r=>r.provenance!=='rendered-1280x720-raster'))return undefined;
 const rows=extrema.map(r=>({observed:r,diagnostic:diagnostics.find(d=>d.step===r.step)}));
 if(rows.some(r=>!Number.isFinite(r.diagnostic?.denseAmplitudeV)))return undefined;
 const C=readings.find(r=>r.kind==='visible-panel').capacitanceMicrofarad*1e-6;
 const Radd=readings.find(r=>r.kind==='visible-panel').addedResistance;
 const uncompress=h=>6*Math.atanh(h/6);
 const stages={
  denseSignal:r=>r.diagnostic.denseAmplitudeV,
  capturedSignal:r=>r.diagnostic.capturedAmplitudeV,
  displayPolyline:r=>uncompress(r.diagnostic.polylineHalfSpanDiv)*r.observed.voltsPerDiv,
  rasterUnrounded:r=>uncompress(r.diagnostic.rasterHalfSpanDiv)*r.observed.voltsPerDiv,
  rasterQuantized:r=>uncompress((r.observed.yHigh-r.observed.yLow)/2)*r.observed.voltsPerDiv
 };
 const pairs=amplitude=>Array.from({length:5},(_,j)=>({frequency:rows[2*j].observed.frequency,z:100*amplitude(rows[2*j+1])/amplitude(rows[2*j])}));
 function reduce(p){
  const [a,b,c]=p.slice(2),w1=2*Math.PI*a.frequency,w2=2*Math.PI*b.frequency,w=2*Math.PI*c.frequency;
  const L=Math.sqrt((a.z*a.z-b.z*b.z-(1/w1**2-1/w2**2)/C**2)/(w1**2-w2**2));
  return {L_H:L,R_ohm:Math.sqrt(c.z*c.z-(w*L-1/(w*C))**2)-100-Radd};
 }
 const results={};for(const [name,amplitude]of Object.entries(stages))results[name]=reduce(pairs(amplitude));
 // Hidden specimen parameters appear only in this post-answer diagnostic.
 // No policy import or numeric measurement path can access this comparison.
 const ideal=rows.filter((_,i)=>i%2===0).map(r=>{const w=2*Math.PI*r.observed.frequency;return {frequency:r.observed.frequency,z:Math.hypot(s.circuit.R+100+Radd,w*s.circuit.L-1/(w*C))};});
 const analytic=reduce(ideal),delta=(a,b)=>({L_H:a.L_H-b.L_H,R_ohm:a.R_ohm-b.R_ohm});
 const effects={residualDynamics:delta(results.denseSignal,analytic),captureSampling:delta(results.capturedSignal,results.denseSignal),staticSpan:delta(results.displayPolyline,results.capturedSignal),rasterRegistration:delta(results.rasterUnrounded,results.displayPolyline),endpointRounding:delta(results.rasterQuantized,results.rasterUnrounded)};
 const q=s.referenceSummary.metrology.quantization;
 const systematic={L_H:0,R_ohm:0};for(const [name,d]of Object.entries(effects))if(name!=='endpointRounding')for(const k of Object.keys(systematic))systematic[k]+=Math.abs(d[k]);
 return {role:'post-answer author QA; no private correction enters reference',results,effects,totalNativeMinusAnalytic:delta(results.rasterQuantized,analytic),systematicMagnitudeSum:systematic,k2PlusSystematic:{L_H:2*q.L_H.standard+systematic.L_H,R_ohm:2*q.R_ohm.standard+systematic.R_ohm},unchangedTolerance:{L_H:.025*s.circuit.L,R_ohm:Math.max(1,.05*s.circuit.R)},limitations:['Assigned-case acquired windows only; not a worst-case all-seed coverage guarantee','Dense and captured signals use forward physics, not an independent circuit laboratory measurement','Independent circuit/conditioner integrator tests remain separately required','Endpoint rounding is reported separately, not double-counted as a systematic addition to its own k=2 uncertainty']};
}
