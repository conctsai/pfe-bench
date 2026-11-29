import {G, layoutFor} from './geometry.js';
export const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
export const quantize = (x,q) => Number((Math.round(x/q)*q).toFixed(9));
const logCosh = x => Math.abs(x)+Math.log1p(Math.exp(-2*Math.abs(x)))-Math.LN2;

// Finite pole pair, with smooth fringing. x and fringeMM are millimetres.
export function fieldFactor(x, field) {
 const w=field.fringeMM;
 return .5*(Math.tanh((x-G.pole.start)/w)-Math.tanh((x-G.pole.end)/w));
}
export function fieldPrimitive(x, field) {
 const w=field.fringeMM;
 return .5*w*(logCosh((x-G.pole.start)/w)-logCosh((x-G.pole.end)/w));
}
// Integrate Bz over the finite rectangular mean turn, NOT a point pickup.
export function fluxWb(x, field) {
 const a=G.coil.meanX/2;
 return field.peakT*G.coil.meanY*1e-6*
  (fieldPrimitive(x+a,field)-fieldPrimitive(x-a,field));
}
export function emfV(x, speedMMS, winding, field) {
 const a=G.coil.meanX/2;
 const gradient=field.peakT*G.coil.meanY*1e-6*
  (fieldFactor(x+a,field)-fieldFactor(x-a,field));
 return -winding.sign*winding.turns*gradient*speedMMS;
}
// Faraday's integral law gives the physical emf area over a moving aperture.
export function apertureAreaMVS(x0,x1,dt,winding,field,offsetMV) {
 return offsetMV*dt-1000*winding.sign*winding.turns*(fluxWb(x1,field)-fluxWb(x0,field));
}
export function adc(voltageMV,limitMV=G.voltageLimitMV) {
 return {value:quantize(clamp(voltageMV,-limitMV,limitMV),G.voltageQuantumMV),
  overload:Math.abs(voltageMV)>limitMV};
}
export function fluxEstimateUWb(rawMVS, baselineMV, timeS, turns, sign) {
 return -(rawMVS-baselineMV*timeS)*1000/(sign*turns);
}
export function acceptedFlux(submitted, expected) {
 return Number.isFinite(submitted)&&Math.abs(submitted-expected)<=
  Math.max(G.tolerance.absoluteUWb,G.tolerance.relative*Math.abs(expected));
}

const box = (id,c,s) => ({id,c,s});
// These are the same solid dimensions and poses used to build the renderer.
// Internal joints within the pickup assembly are not collision pairs.
export function translatingSolids(x) {
 const c=G.coil, z=c.z, t=c.thickness;
 return [box('saddle',[x,-75,36],G.rail.saddle),
  box('post',[x,-54,53.5],[12,12,27]),box('arm',[x,-42.5,70],[12,35,6]),
  box('coil-front',[x,-23,z],[40,4,t]),box('coil-back',[x,23,z],[40,4,t]),
  box('coil-left',[x-18,0,z],[4,42,t]),box('coil-right',[x+18,0,z],[4,42,t])];
}
export function stationarySolids(variant) {
 const L=layoutFor(variant), o=L.railOrigin, b=L.railBase;
 const floor=b.center[2]+b.size[2]/2-o[2];
 return [box('base',b.center.map((v,i)=>v-o[i]),b.size),
  box('magnet-foot',[155,57,(floor+42)/2],[160,26,42-floor]),
  ...[-20,200].map(x=>box('guide-foot',[x,-75,(floor+14)/2],[8,64,14-floor])),
  ...[-20,200].map(x=>box('hard-stop',[x,-75,30],[8,64,32])),
  box('lower-pole',[155,0,54],[160,88,12]),
  box('upper-pole',[155,0,86],[160,88,12]),
  box('return-yoke',[155,57,70],[160,26,56]),
  box('reference-standard',[L.standard.center[0]-o[0],L.standard.center[1]-o[1],
   (variant==='module'?100:30)-o[2]],[220,54,56])];
}
function boxOverlap(a,b) {
 const overlaps=a.c.map((v,i)=>(a.s[i]+b.s[i])/2-Math.abs(v-b.c[i]));
 return overlaps.every(v=>v>0)?Math.min(...overlaps):0;
}
function cylinderBoxPenetration(center,r,length,axis,b) {
 const axial=(length+b.s[axis])/2-Math.abs(center[axis]-b.c[axis]);
 const other=[0,1,2].filter(i=>i!==axis);
 const distance=Math.hypot(...other.map(i=>Math.max(0,Math.abs(center[i]-b.c[i])-b.s[i]/2)));
 return Math.max(0,Math.min(axial,r-distance));
}
export function penetrationAtPose(x, variant) {
 const fixed=stationarySolids(variant), moving=translatingSolids(x);
 let maximum=0, pair='none';
 function record(p,a,b) { if(p>maximum) {maximum=p;pair=a+' / '+b;} }
 for(const a of moving)for(const b of fixed)record(boxOverlap(a,b),a.id,b.id);
 for(const y of G.rail.rodY) {
  // Rod inside the bearing's actual cylindrical bore: intentional sliding fit.
  record(G.rail.rodRadius-G.rail.boreRadius,'rod','bearing bore');
  for(const b of fixed) record(cylinderBoxPenetration([x,y,24],8,26,0,b),'bearing',b.id);
 }
 const L=layoutFor(variant), controls=L.controls;
 for(const id of ['speed','gate','position']) {
  const p=controls[id];
  // Exact full-turn envelope of the shared knob's ridge corners and pointer.
  // Its central shaft is an intended mechanical joint, not an obstacle.
  record(G.knob.collarTop-G.knob.bottom,id,'collar');
  const center=[p[0],p[1],p[2]+(G.knob.top+G.knob.bottom)/2];
  const height=G.knob.top-G.knob.bottom;
  for(const b of fixed) {
   const global={...b,c:b.c.map((v,i)=>v+L.railOrigin[i])};
   record(cylinderBoxPenetration(center,G.knob.envelopeRadius,height,2,global),id,b.id);
  }
  for(const a of moving) {
   const global={...a,c:a.c.map((v,i)=>v+L.railOrigin[i])};
   record(cylinderBoxPenetration(center,G.knob.envelopeRadius,height,2,global),id,a.id);
  }
 }
 return {penetrationMM:maximum,pair};
}
export function createMotionAudit(variant) {
 let maximum=0, samples=0, pair='none', minX=Infinity, maxX=-Infinity;
 return {
  sample(positionMM) {
   const actual=penetrationAtPose(positionMM,variant); samples++;
   minX=Math.min(minX,positionMM); maxX=Math.max(maxX,positionMM);
   if(actual.penetrationMM>maximum){maximum=actual.penetrationMM;pair=actual.pair;}
  },
  report() {
   return {max_recorded_penetration:maximum,penetration_unit:'mm',threshold_mm:.002,
    evaluated_poses:samples,travel_observed_mm:[minX,maxX],worst_pair:pair,
    scope:'Actual translating saddle, coil, post, arm and annular bearings versus base, pole shoes, yoke and end stops; full rotating knob envelopes versus collars and rail hardware. Intended fixed joints and electrical cable contacts excluded.'};
  }
 };
}

// Exact first-order amplifier step response and aperture integral. Input is
// the physical boxcar emf; output memory produces a measurable decay tail.
export function amplifierStep(y,input,dt,tau=.12) {
 const a=-Math.expm1(-dt/tau);
 return {output:y+a*(input-y),area:input*dt+(y-input)*tau*a};
}

// Exact two passive RC sections driven by the physical ADC-aperture input.
export function cascadeStep(y1,y2,input,dt,tau1=.12,tau2=.6){
 const e1=Math.exp(-dt/tau1),e2=Math.exp(-dt/tau2),a=y1-input,b=y2-input,k=tau1/(tau1-tau2);
 return {first:input+a*e1,output:input+b*e2+a*k*(e1-e2),
  area:input*dt+b*tau2*(1-e2)+a*k*(tau1*(1-e1)-tau2*(1-e2))};
}
