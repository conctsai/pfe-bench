import {referenceTools} from '../shared/bench-metrology.js';
import {protocolDimensionsView,protocolApparatusView,protocolScopeView,
 protocolPlaqueView,protocolGateView,protocolRootView} from './protocol-geometry.js';

// Independent rank-one point-mass characteristic, written from the human guide's BVP.
// c0..c3 are fundamental functions of y''''=beta^4 y, not specimen properties.
export function loadedRoot(mu,s,flex=0) {
 const c=(b,u)=>{const x=b*u;return [(Math.cosh(x)+Math.cos(x))/2,
  (Math.sinh(x)+Math.sin(x))/(2*b),(Math.cosh(x)-Math.cos(x))/(2*b*b),
  (Math.sinh(x)-Math.sin(x))/(2*b**3)];};
 const determinant=b=>{
  const full=c(b,1),left=c(b,s),right=c(b,1-s),q=mu*b**4;
  const A=full[0]+q*left[2]*right[1]+flex*(b**4*full[3]+q*left[1]*right[1]),B=full[1]+q*left[3]*right[1];
  const C=b**4*full[3]+q*left[2]*right[0]+flex*(b**4*full[2]+q*left[1]*right[0]),D=full[0]+q*left[3]*right[0];
  return A*D-B*C;
 };
 let lo=.0001,hi=1.876;
 for(let i=0;i<64;i++) {const mid=(lo+hi)/2;if(determinant(mid)>0) lo=mid;else hi=mid;}
 return (lo+hi)/2;
}
export function loadedInverse({lengthMM,diameterMM,massG},addedMassG,positionMM,frequencyHz) {
 const L=lengthMM/1000,d=diameterMM/1000,m=massG/1000;
 const beta=loadedRoot(addedMassG/massG,positionMM/lengthMM);
 return (2*Math.PI*frequencyHz)**2*m*L**3/(beta**4*(Math.PI*d**4/64))/1e9;
}
// Upstream point-load flexibility. Inputs are interpolated native optical edges,
// two carriage encoders and a weighed mass difference, all in indicated units.
export function staticRootInverse({lengthMM,diameterMM},addedMassG,bareEdgeMM,observations) {
 const x=.96*lengthMM/1000,F=addedMassG/1000*9.80665;
 const rows=observations.map(({positionMM,edgeMM})=>{const a=positionMM/1000;
  return {A:a*a*(3*x-a)/6,B:a*x,D:(bareEdgeMM-edgeMM)/1000/F};});
 const [p,q]=rows,det=p.A*q.B-q.A*p.B;
 const invEI=(p.D*q.B-q.D*p.B)/det,invK=(p.A*q.D-q.A*p.D)/det;
 return {modulus:1/(invEI*(Math.PI*(diameterMM/1000)**4/64))/1e9,
  stiffness:invK>0?1/invK:Infinity};
}
export function compliantLoadedInverse(d,addedMassG,positionMM,frequencyHz,K) {
 const L=d.lengthMM/1000,m=d.massG/1000,I=Math.PI*(d.diameterMM/1000)**4/64;
 const predicted=E=>loadedRoot(addedMassG/d.massG,positionMM/d.lengthMM,E*1e9*I/(K*L))**2*
  Math.sqrt(E*1e9*I/(m*L**3))/(2*Math.PI);
 let lo=.01,hi=10000;
 if(!(predicted(lo)<frequencyHz&&predicted(hi)>frequencyHz)) throw Error('Root calibration and dynamic frequency inconsistent');
 for(let i=0;i<64;i++) {const mid=(lo+hi)/2;if(predicted(mid)<frequencyHz) lo=mid;else hi=mid;}
 return (lo+hi)/2;
}
export function createTipPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const read=()=>readDisplay();
 const setFrequency=f=>turnTo('coarse',Math.round(f*100)/100,()=>read().frequencyHz,5);
 function* photo(name,caption,pose) {
  yield front();note('tip-mass-'+name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* sample(f) {
  yield* setFrequency(f);yield wait(6);
  const r=read();if(!r.power||!r.excite||r.measuring||r.clipped) throw Error('Need aligned, unclipped optical vibration');
  const p={frequencyHz:r.frequencyHz,peakToPeakV:r.peakToPeakV};summary.readings.push(p);return p;
 }
 function* scan(lo,hi,step) {
  let best=null;
  for(let i=0;i<=Math.round((hi-lo)/step);i++) {
   const p=yield* sample(lo+i*step);
   if(!best||p.peakToPeakV>best.peakToPeakV) best=p;
  }
  return best;
 }
 function* cursor(id,t) {
  const key=id==='cursorA'?'cursorAS':'cursorBS';
  yield* turnTo(id,Math.round(t*10000)/10000,()=>read()[key],.01);
  const r=read();return {t:r[key],v:r[id==='cursorA'?'voltageA':'voltageB']};
 }
 function* crossing(id,lo,hi,level) {
  let a=yield* cursor(id,lo),b=yield* cursor(id,hi);
  if(!(a.v<=level&&b.v>=level)) throw Error('Cursors must bracket the same rising optical edge');
  for(let i=0;i<12&&b.t-a.t>.00011;i++) {
   const p=yield* cursor(id,(a.t+b.t)/2);if(p.v<level) a=p;else b=p;
  }
  return yield* cursor(id,a.t+(b.t-a.t)*(level-a.v)/Math.max(.00001,b.v-a.v));
 }
 function* edge() {
  for(let i=0;i<40;i++) {
   const v=read().voltageV;if(Math.abs(v-2.5)<.025) break;
   yield camera.hit('gate','turn',v>=4.99?-2.5:v<=.01?2.5:2.5-v);
   if(i===39) throw Error('Could not align the optical edge');
  }
  yield wait(.15);const r=read();
  if(r.excite||r.voltageV<=.05||r.voltageV>=4.95) throw Error('Need a quiet partial upper shadow');
  const observation={gateMM:r.gateMM,voltageV:r.voltageV,positionMM:r.positionMM,
   edgeMM:r.gateMM+.5*(.5-r.voltageV/5)};
  summary.readings.push(observation);return observation;
 }
 function* actions() {
  const compliant=read().rootFixture==='flexure';
  let bareEdge=null,rootCalibration=null;
  note('tip-mass-overview','Additional mass thin rod: Movable split ring, air flow lateral excitation, and photoelectric gate oscilloscope; both the root-end clamp and loading conditions affect the static and dynamic responses of the beam.',false);
  yield* photo('boundary',compliant?
   'The nameplate identifies a root clamp that prevents translation but allows elastic rotation. Determine its torsional stiffness experimentally. The optical flag height, sampling clock, force, and weighing calibrations are independent.':
   'The nameplate indicates the root-end translation and angular lock, free tip, collar center a, and airflow/photoelectric position. It also lists the range and sampling specifications. For the concentrated mass inversion model, please refer to the operating instructions.',protocolPlaqueView());
  yield front();if(!read().power) yield camera.hit('power','press');
  if(!read().measuring) yield camera.hit('measure','press');
  if(read().mounted) {yield camera.hit('load','press');yield wait(1.3);}
  for(const id of ['length','diameter']) yield camera.hit(id,'turn',-20);
  const d=read();if(!Object.values(d.contact).every(Boolean)) throw Error('Incomplete rod metrology');
  summary.readings.push({lengthMM:d.lengthMM,diameterMM:d.diameterMM});
  yield* photo('dimensions',`Contact span L=${d.lengthMM.toFixed(1)} mm, circular rod diameter d=${d.diameterMM.toFixed(2)} mm. The moment of inertia about the axis of symmetry is πd⁴/64.`,protocolDimensionsView());
  yield front();yield camera.hit('measure','press');yield wait(3.5);
  const bare=read();if(!bare.massStable) throw Error('Need stable bare mass');
  summary.readings.push({bareMassG:bare.massG});
  yield* photo('bare-mass',`The loop is placed on the side service bracket, and the mass of the round rod is m=${bare.massG.toFixed(2)} g.`,protocolDimensionsView());
  yield front();
  if(compliant) {
   bareEdge=yield* edge();
   yield* photo('bare-edge',`The static optical position of the bare rod is: z=${bareEdge.gateMM.toFixed(3)} mm, with transmission of ${bareEdge.voltageV.toFixed(3)} V; the simulated voltage within 0.5 mm can be finely divided at the edge position.`,protocolGateView());
   yield front();
  }
  yield camera.hit('measure','press');
  yield* turnTo('position',compliant?250:Math.round(.82*d.lengthMM*10)/10,()=>read().positionMM,2);
  yield camera.hit('load','press');yield wait(1.3);
  if(!read().mounted||read().transferring) throw Error('Collar did not dock');
  yield* photo('load','The two halves of the ring move sideways first, then close together. It can only be moved or disassembled when the HOLD service bracket is in place. After RUN, the bracket moves downward.',protocolApparatusView());
  yield front();yield camera.hit('measure','press');yield wait(3.5);
  let total=read();if(!total.massStable) throw Error('Need stable loaded mass');
  const M=total.massG-bare.massG;
  summary.readings.push({loadedMassG:total.massG,addedMassG:M,positionMM:total.positionMM});
  yield* photo('loaded-mass',`After loading, the total mass is ${total.massG.toFixed(2)} g. The difference in mass is M=${M.toFixed(2)} g. The center of the loop is at a=${total.positionMM.toFixed(1)} mm.`,protocolDimensionsView());
  yield front();
  const firstEdge=yield* edge();
  if(compliant) {
   yield* photo('static-near',`Ring center a=${firstEdge.positionMM.toFixed(1)} mm: z=${firstEdge.gateMM.toFixed(3)} mm, Transmission ${firstEdge.voltageV.toFixed(3)} V. The additional gravity causes the upper edge of the rod to descend.`,protocolGateView());
   yield front();yield camera.hit('measure','press');
   yield* turnTo('position',325,()=>read().positionMM,2);
   yield camera.hit('measure','press');yield wait(3.5);total=read();
   const secondEdge=yield* edge();
   rootCalibration=staticRootInverse(d,M,bareEdge.edgeMM,[firstEdge,secondEdge]);
   summary.readings.push({staticModulusGPa:rootCalibration.modulus,inferredRootNmRad:rootCalibration.stiffness,
    loadedMassG:total.massG,positionMM:total.positionMM});
   yield* photo('static-far',`At a = ${secondEdge.positionMM.toFixed(1)} mm, z = ${secondEdge.gateMM.toFixed(3)} mm and transmission = ${secondEdge.voltageV.toFixed(3)} V. Compare the edge offsets relative to the bare rod at two positions to separate beam bending from root rotation.`,protocolGateView());
   yield front();
  }
  summary.readings.push({alignedLightV:read().voltageV,gateMM:read().gateMM});
  yield* photo('alignment','Turn off the sinusoidal drive. Adjust the GATE height until the stationary optical flag gives a transmitted-light signal of about 2.5 V. Leave a gap between the probe and the rod.',protocolGateView());
  yield front();yield camera.hit('excite','press');
  const rough=yield* scan(6,36,1);
  const refined=yield* scan(rough.frequencyHz-1,rough.frequencyHz+1,.1);
  const peak=yield* scan(refined.frequencyHz-.1,refined.frequencyHz+.1,.02);
  yield* sample(peak.frequencyHz);
  yield* photo('resonance',`The maximum peak-to-peak signal occurs near ${peak.frequencyHz.toFixed(2)} Hz. Dwell for 6 s at each frequency and check for detector clipping. Then measure the period independently with the time cursors.`,protocolScopeView());
  if(compliant) {
   yield wait(.017);
   yield* photo('root-motion','Sinusoidal excitation still works: The root end is fixed in position, and the rotating chuck moves along with the true slope of the same beam. Neither the static nor the dynamic angle is magnified; the photoelectric waveform is the main dynamic reading.',protocolRootView());
  }
  yield front();yield camera.hit('capture','press');yield wait(1.05);
  if(read().captureStatus!=='held') throw Error('Wait for the 1 s scope capture');
  const T=1/read().frequencyHz,level=2.5;
  let previous=yield* cursor('cursorA',0),bracket=null;
  for(let i=1;i<=16;i++) {
   const p=yield* cursor('cursorA',i*T/8);
   if(previous.v<=level&&p.v>=level) {bracket=[previous.t,p.t];break;}previous=p;
  }
  if(!bracket) throw Error('No rising edge in the captured trace');
  const A=yield* crossing('cursorA',...bracket,level);
  const B=yield* crossing('cursorB',A.t+3*T-T/8,A.t+3*T+T/8,level);
  const deltaMS=read().deltaMS,frequencyHz=3000/deltaMS;
  summary.readings.push({cursorAS:A.t,voltageA:A.v,cursorBS:B.t,voltageB:B.v,
   periods:3,deltaMS,measuredFrequencyHz:frequencyHz});
  yield* photo('period',`The photoelectric voltage intersection points in the same direction are separated by 3 periods: A=${(A.t*1000).toFixed(1)} ms, B=${(B.t*1000).toFixed(1)} ms, Δt=${deltaMS.toFixed(1)} ms, f=3/Δt=${frequencyHz.toFixed(3)} Hz.`,protocolScopeView());
  const modulus=rootCalibration?
   compliantLoadedInverse({...d,massG:bare.massG},M,total.positionMM,frequencyHz,rootCalibration.stiffness):
   loadedInverse({...d,massG:bare.massG},M,total.positionMM,frequencyHz);
  summary.readings.push({dynamicModulusGPa:modulus});
  yield front();note('tip-mass-result',rootCalibration?
   `Optical static difference calibration results in a root-end stiffness of approximately ${rootCalibration.stiffness.toFixed(2)} N m/rad. Substituting the true oscilloscope period into the flexible root-end concentrated mass model, the dynamic Young's modulus is ${modulus.toFixed(2)} GPa.`:
   `Using measured values of m, M, a, L, d, and the oscilloscope period, the first mode of the concentrated mass beam was calculated. The dynamic Young's modulus is ${modulus.toFixed(2)} GPa.`,true,6);
  yield {action:'answer',modulus};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
