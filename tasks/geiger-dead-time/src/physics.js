// Time is in seconds; event intensities are in s^-1. No rendering dependencies.
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

export function randomStream(seed) {
 let s = seed >>> 0;
 return () => {
  s = (s + 0x6d2b79f5) >>> 0;
  let x = s;
  x = Math.imul(x ^ (x >>> 15), x | 1);
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  // Open interval: neither infinite waits nor exact zero interarrival times.
  return (((x ^ (x >>> 14)) >>> 0) + .5) / 4294967296;
 };
}

export function observedRate(incidentRate, deadSeconds) {
 return incidentRate / (1 + incidentRate * deadSeconds);
}
export function incidentRate(observed, deadSeconds) {
 if (observed * deadSeconds >= 1) return Infinity;
 return observed / (1 - observed * deadSeconds);
}

// A continuous Poisson stream. A rejected event NEVER moves readyAt.
// The pending event is retained across waits, so splitting a gate into actions
// changes neither its count nor the random sequence. Source changes are allowed
// only between gates by world.js, when a fresh stationary stream is selected.
export function eventCounter(rate, deadSeconds, random = Math.random) {
 if (!Number.isFinite(rate) || rate < 0 || !Number.isFinite(deadSeconds)
     || deadSeconds < 0) throw Error('Invalid event counter');
 let time = 0, readyAt = -Infinity, nextAt = Infinity;
 let accepted = 0, incident = 0;
 const tail = []; let tailCursor=0;
 const exponential = () => -Math.log(random()) / rate;
 if (rate > 0) nextAt = exponential();
 return {
  advance(seconds) {
   if (!Number.isFinite(seconds) || seconds < 0) throw Error('Invalid duration');
   const end = time + seconds;
   while (nextAt < end) {
    const acceptedEvent = nextAt >= readyAt;
    incident++;
    if (acceptedEvent) {
     accepted++;
     readyAt = nextAt + deadSeconds;
    }
    if(tail.length<48)tail.push({t:nextAt,accepted:acceptedEvent});
    else {const entry=tail[tailCursor];entry.t=nextAt;entry.accepted=acceptedEvent;tailCursor++;if(tailCursor===48)tailCursor=0;}
    nextAt += exponential();
   }
   time = end;
   return {time, count:accepted};
  },
  // Diagnostics for independent physics tests, not a public target/readout.
  inspect: () => ({time, count:accepted, incident, readyAt,
   nextAt, tail:[...tail.slice(tailCursor),...tail.slice(0,tailCursor)].map(e => ({...e}))})
 };
}

// Exact two-contribution inversion. These are four measured TOTAL rates,
// including background; subtracting background before dead-time correction is
// not exact. Use only displayed integer counts / displayed elapsed time.
export function twoSourceDeadTime({background:b, a, ab, b:c}) {
 const rates = [b, a, c, ab];
 if (rates.some(v => !Number.isFinite(v) || v < 0)
     || !(ab > Math.max(a, c)) || !(a > b && c > b))
  throw Error('Need four valid measured rates');
 const residual = t => incidentRate(ab,t) - incidentRate(a,t)
  - incidentRate(c,t) + incidentRate(b,t);
 if (residual(0) >= 0) throw Error('No resolved positive dead time; count longer');
 let lo = 0, hi = (1 - 1e-10) / ab;
 for (let i=0; i<80; i++) {
  const mid = (lo + hi) / 2;
  if (residual(mid) > 0) hi = mid; else lo = mid;
 }
 return (lo + hi) / 2;
}

export function quantizeTime(seconds) {
 return Math.round(seconds * 100) / 100;
}

export const ACTIVATED_HALF_LIVES = Object.freeze({A:3240,B:9360});
export function decayingCounter(background,a,b,age,deadSeconds,random) {
 const kA=Math.LN2/ACTIVATED_HALF_LIVES.A,kB=Math.LN2/ACTIVATED_HALF_LIVES.B;
 const rate=t=>background+a*Math.exp(-kA*(age+t))+b*Math.exp(-kB*(age+t));
 const ceiling=rate(0);let time=0,ready=-Infinity,count=0,next=ceiling>0?-Math.log(random())/ceiling:Infinity;
 return {advance(seconds) {
  const end=time+seconds;
  while(next<end) {
   if(random()*ceiling<rate(next)&&next>=ready) {count++;ready=next+deadSeconds;}
   next+=-Math.log(random())/ceiling;
  }
  time=end;return {time,count};
 }};
}
// Adiabatic renewal rate: decay varies by <1e-7 during a detector dead window.
export function integratedDecayRate(record,bg,a,b,tau) {
 const n=80,dt=record.T/n;let sum=0;
 for(let j=0;j<=n;j++) {
  const time=record.startS+j*dt;
  const rate=bg+a*Math.exp(-Math.LN2*time/ACTIVATED_HALF_LIVES.A)+b*Math.exp(-Math.LN2*time/ACTIVATED_HALF_LIVES.B);
  sum+=(j===0||j===n?1:j%2?4:2)*observedRate(rate,tau);
 }
 return sum*dt/3/record.T;
}
export function decayTwoSourceDeadTime(records) {
 const rate=k=>records[k].N/records[k].T;
 const expected=(r,bg,a,b,t)=>integratedDecayRate(r,bg,a,b,t);
 const amplitude=(r,bg,t,isA)=>{let lo=0,hi=1e5;for(let i=0;i<70;i++){const m=(lo+hi)/2;
  const p=expected(r,bg,isA?m:0,isA?0:m,t);if(p>r.N/r.T)hi=m;else lo=m;}return (lo+hi)/2;};
 const residual=t=>{const bg=incidentRate(rate('background'),t),a=amplitude(records.a,bg,t,true),b=amplitude(records.b,bg,t,false);
  return expected(records.ab,bg,a,b,t)-rate('ab');};
 let lo=0,hi=.0008;if(residual(lo)<0||residual(hi)>0)throw Error('Decay-aware loss not resolved');
 for(let i=0;i<65;i++){const mid=(lo+hi)/2;if(residual(mid)>0)lo=mid;else hi=mid;}
 return (lo+hi)/2;
}

// Circular entrance solid angle, normalized to the reference source distance.
export function geometricCollection(d,r=10,offset=25) {
 // Off-axis entrance solid angle integrates the same two source axis offsets
 // shown beneath the tube. An axis-distance dial is not an inverse-square law.
 const solid=z=>{let sum=0;const nr=12,na=64;
  for(let i=0;i<nr;i++){const rho=r*(i+.5)/nr;
   for(let j=0;j<na;j++){const angle=2*Math.PI*(j+.5)/na;
    const distance2=z*z+(rho*Math.cos(angle)-offset)**2+(rho*Math.sin(angle))**2;
    sum+=z*rho/distance2**1.5*(r/nr)*(2*Math.PI/na);}}
  return sum;};
 return solid(d)/solid(40);
}
