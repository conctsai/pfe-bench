// SI internally: E [V/m], P,D [C/m²], Q [C], t [s].
export const EPS0 = 8.8541878128e-12;
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const quantize = (x, q) => Math.round(x / q) * q;

// A deterministic Preisach-like ensemble. The threshold median is NOT the
// measured coercive field: bias, background, loading and switching time matter.
export function makeMaterial({Ps, median, spread, bias=0, disorder=.12*spread, epsilon=280, tau=.00065, count=81}) {
 if (!(Ps>0 && median>spread && spread>0 && epsilon>0 && tau>0 && count>=3))
  throw Error('Invalid material');
 const domains=Array.from({length:count}, (_,i)=>{
  const u=(i+.5)/count;
  const width=median+spread*(2*u-1);
  const center=bias+disorder*Math.sin(i*2.399963229728653);
  return {up:center+width, down:center-width, weight:1/count};
 });
 return {Ps, epsilon, tau, domains};
}

export function initialMemory(material, polarity=0) {
 const relay=material.domains.map((_,i)=>polarity===0?(i%2?1:-1):Math.sign(polarity));
 return {relay, fractions:[...relay]};
}

export function polarization(material, memory) {
 return material.Ps*memory.fractions.reduce((s,x,i)=>s+x*material.domains[i].weight,0);
}

// Ideal HV source -> ferroelectric sample -> Cs -> ground. X is a
// differential sample-voltage divider, NOT the generator voltage divider.
export function circuit(sourceV, P, specimen) {
 const {areaM2:A, thicknessM:d, seriesF:C, epsilon}=specimen;
 const background=EPS0*epsilon;
 const E=(sourceV-A*P/C)/(d+A*background/C);
 const D=P+background*E, Q=A*D;
 return {E, P, D, Q, sampleV:E*d, capacitorV:Q/C, sourceV};
}

export function createDynamics(material, specimen, polarity=0) {
 const memory=initialMemory(material,polarity);
 const p=polarization(material,memory);
 return {memory, ...circuit(0,p,{...specimen,epsilon:material.epsilon}), currentA:0, t:0, drivePhase:0};
}

// Thresholds see the real loaded field. Only time evolution changes domain
// memory; changing a range, clearing the screen or reducing drive never resets it.
export function step(dyn, material, specimen, sourceV, dt) {
 if (!(dt>0 && Number.isFinite(sourceV))) throw Error('Invalid integration step');
 const s={...specimen,epsilon:material.epsilon};
 const before=circuit(sourceV,polarization(material,dyn.memory),s);
 const a=-Math.expm1(-dt/material.tau);
 material.domains.forEach((h,i)=>{
  if(before.E>=h.up) dyn.memory.relay[i]=1;
  else if(before.E<=h.down) dyn.memory.relay[i]=-1;
  dyn.memory.fractions[i]+=a*(dyn.memory.relay[i]-dyn.memory.fractions[i]);
 });
 const next=circuit(sourceV,polarization(material,dyn.memory),s);
 const currentA=(next.Q-dyn.Q)/dt;
 Object.assign(dyn,next,{currentA,t:dyn.t+dt});
 return dyn;
}

export function drive(dyn, material, specimen, {amplitudeV, frequencyHz}, seconds, onStep=()=>{}) {
 if (!(seconds>=0 && seconds<=120 && frequencyHz>0 && amplitudeV>=0)) throw Error('Invalid drive');
 if(seconds===0)return;
 const n=Math.ceil(seconds/Math.min(material.tau/8,1/(frequencyHz*900)));
 const dt=seconds/n;
 for(let j=0;j<n;j++) {
  const previousT=dyn.t;
  dyn.drivePhase+=2*Math.PI*frequencyHz*dt;
  const sourceV=amplitudeV*Math.sin(dyn.drivePhase);
  step(dyn,material,specimen,sourceV,dt);
  onStep(dyn,previousT);
 }
}

// Intercepts of measured D(E), with the dielectric background INCLUDED.
// Opposite branches remove imprint bias; no Ps/threshold shortcut is used.
export function loopIntercepts(points) {
 // A quantized ADC can land exactly on an axis; these are observations,
 // not absent sign changes. Include them before interpolating straddling pairs.
 const e0=points.filter(p=>p.E===0).map(p=>p.D);
 const d0=points.filter(p=>p.D===0).map(p=>p.E);
 for(let i=1;i<points.length;i++) {
  const a=points[i-1],b=points[i];
  if(a.E*b.E<0) e0.push(a.D+(b.D-a.D)*(-a.E)/(b.E-a.E));
  if(a.D*b.D<0) d0.push(a.E+(b.E-a.E)*(-a.D)/(b.D-a.D));
 }
 const pair=xs=>xs.length>=2?(Math.max(...xs)-Math.min(...xs))/2:null;
 return {Pr:pair(e0)===null?null:pair(e0)*100, Ec:pair(d0)===null?null:pair(d0)/1e5};
}
