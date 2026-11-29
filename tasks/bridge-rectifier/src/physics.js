// Full bridge: D1 A→+, D2 B→+, D3 −→A, D4 −→B.
// Constant forward drop per junction; winding resistance limits charging current.
export const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
export const quantize=(x,q)=>Math.round(x/q)*q;
export function rectifiedEMF(t,s,d) {
 if (!s.power) return 0;
 const u=Math.SQRT2*s.voltage*Math.sin(2*Math.PI*s.frequency*t);
 const conducting=u>=0 ? s.links.d1&&s.links.d4 : s.links.d2&&s.links.d3;
 return conducting ? Math.max(0,Math.abs(u)-2*d.forwardV) : 0;
}
export function effectiveLoad(s,d) {
 return 1/(1/1e6+(s.links.load?1/d.resistanceOhm:0)); // 1 MΩ scope probe
}
export function chargeStep(v,emf,dt,R,C,Rs) {
 if (C===0) return emf*R/(R+Rs);
 if (emf<=v) return v*Math.exp(-dt/(R*C));
 const tau=C/(1/R+1/Rs), equilibrium=emf*R/(R+Rs);
 return equilibrium+(v-equilibrium)*Math.exp(-dt/tau);
}
export function evolve(s,d,previous,seconds,recordWindow=.12) {
 if (!Number.isFinite(seconds)||seconds<0) throw Error('Invalid interval');
 const R=effectiveLoad(s,d), C=s.links.cap?d.capacitanceF:0;
 const start=previous.time??0, end=start+seconds;
 const stored=previous.capVoltage??previous.voltage??0;
 let v=C>0?stored:(previous.voltage??0), low=previous.lowpass??0, t=start;
 const trace=[], dtNom=1/(2048*s.frequency), acTau=.03;
 const cutoff=Math.max(start,end-recordWindow);
 // Midpoint source with exact local RC update; resolves a line cycle in 2048 steps.
 const n=Math.ceil(seconds/dtNom-1e-9);
 for(let i=0;i<n;i++) {
  const dt=Math.min(dtNom,end-t), old=v;
  v=chargeStep(v,rectifiedEMF(t+(C===0?dt:dt/2),s,d),dt,R,C,d.sourceOhm);
  const average=(old+v)/2;
  low=average+(low-average)*Math.exp(-dt/acTau);
  t=start+Math.min((i+1)*dtNom,seconds);
  if(t>=cutoff-1e-12) trace.push({t,v,ac:v-low});
 }
 // The disconnected capacitor retains charge and bleeds through a 220 Ω safety contact.
 const capVoltage=C>0?v:d.capacitanceF>0?stored*Math.exp(-seconds/(220*d.capacitanceF)):0;
 return {time:end,voltage:v,capVoltage,lowpass:low,trace};
}
export function stats(samples) {
 if(!samples.length) return null;
 let sum=0, min=Infinity, max=-Infinity;
 for(const x of samples) { sum+=x; min=Math.min(min,x); max=Math.max(max,x); }
 return {mean:sum/samples.length,min,max,pp:max-min};
}
export function cycleTrace(trace,frequency,time) {
 const T=1/frequency, end=Math.floor((time+1e-9)/T)*T, start=end-T;
 return trace.filter(p=>p.t>start+1e-10&&p.t<=end+1e-10);
}
export function steady(s,d) {
 // Used only by physics tests and the private answer checker, never by the policy.
 let prev={time:0,voltage:0,lowpass:0}, wave=[];
 for(let k=0;k<400;k++) {
  const last=prev.voltage;
  prev=evolve(s,d,prev,1/s.frequency);
  wave=prev.trace;
  if(k>5&&Math.abs(prev.voltage-last)<1e-10) break;
 }
 return {...stats(wave.map(p=>p.v)),trace:wave};
}
export function digitize(trace,s,scope) {
 const volts=scope.volts[s.voltsIndex], span=8*volts, q=span/(2**scope.adcBits-1);
 const offset=s.offset, values=[], ac=s.coupling==='AC';
 let clipped=false;
 for(const p of trace) {
  const physical=ac?p.ac:p.v;
  // Finite gain and DC offset of the scope input amplifier. Hum is a
  // deterministic voltage at that physical input; no answer is altered.
  const value=1.11*physical+.637+.007*Math.sin(2*Math.PI*137*(p.t??0)+.23), normalized=(value-offset)/span+.5;
  if(normalized<0||normalized>1) clipped=true;
  const code=Math.round(clamp(normalized,0,1)*(2**scope.adcBits-1));
  values.push(offset+(code/(2**scope.adcBits-1)-.5)*span);
 }
 const a=stats(values);
 return {values,clipped,quantumV:q,
  meanV:a&&!clipped?quantize(a.mean,scope.digits):null,
  ppV:a&&!clipped?quantize(a.pp,scope.digits):null};
}
