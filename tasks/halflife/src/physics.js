import {transport,efficiency,darkRate,uniform,exponential,selectRay,advancePhotons} from '../radioactivity/physics.js';

export function sourceRate(s,time=s.time){return transport(s).sourceCandidateRate*(Math.exp(-s.decayConstant*(s.initialSourceAge+time))+(s.persistentSourceFraction??0));}
export function integratedHazard(amplitude,background,k,dt){return (k>0?amplitude*(-Math.expm1(-k*dt))/k:amplitude*dt)+background*dt;}
// Safeguarded inverse of A(1-exp(-k*dt))/k + B*dt. The residual hazard,
// rather than a freshly sampled interarrival, survives every action boundary.
export function invertHazard(H,A,B,k,limit){
 if(!(k>0)||A===0)return H/(A+B);
 if(B===0)return H*k/A>=1?limit:Math.min(limit,-Math.log1p(-H*k/A)/k);
 let lo=0,hi=limit,x=Math.min(limit,H/(A+B));
 for(let i=0;i<18;i++){
  const f=integratedHazard(A,B,k,x)-H;
  if(Math.abs(f)<1e-12*Math.max(1,H))return x;
  if(f>0)hi=x;else lo=x;
  const next=x-f/(A*Math.exp(-k*x)+B);x=next>lo&&next<hi?next:(lo+hi)/2;
 }
 return x;
}
export function advanceDecayingPhotons(s,seconds){
 // Exact legacy path: no new draws, arithmetic or state fields when k = 0.
 if(!(s.decayConstant>0))return advancePhotons(s,seconds);
 const t=transport(s),eta=efficiency(s),bg=s.backgroundRate,dark=darkRate(s),steady=t.sourceCandidateRate*(s.persistentSourceFraction??0),B=bg+dark+steady,k=s.decayConstant,end=s.time+seconds;let time=s.time;
 let A=t.sourceCandidateRate*Math.exp(-k*(s.initialSourceAge+time));
 for(;;){
  const mass=integratedHazard(A,B,k,end-time);
  if(s.eventHazard>mass){s.eventHazard-=mass;break;}
  const dt=invertHazard(s.eventHazard,A,B,k,end-time);time+=dt;A=t.sourceCandidateRate*Math.exp(-k*(s.initialSourceAge+time));
  const rate=A+B,type=uniform(s)*rate;let pulse=false;s.statistics.candidates++;
  if(type<A+steady){const ray=selectRay(t,uniform(s));pulse=uniform(s)<ray.transmission*eta;s.statistics.sourceCandidates++;}
  else if(type<A+steady+bg){pulse=uniform(s)<eta;s.statistics.backgroundCandidates++;}else pulse=true;
  if(pulse){s.statistics.ionizations++;if(time>=s.deadUntil){s.deadUntil=time+s.deadTime;s.lastAccepted=time;s.statistics.detected++;if(s.running)s.count++;}else s.statistics.deadRejected++;}
  s.eventHazard=exponential(s);
 }
 s.time=end;if(s.running)s.elapsed+=seconds;
}

// Exposure integral of the local nonparalyzable renewal response r/(1+tau*r).
// Rate variation over a recovery interval is O(k*tau), bounded and tested.
// The fit accounts for the full exposure duration, not its midpoint rate.
export function expectedCounts(amplitude,background,k,start,duration,tau){
 const u=amplitude*Math.exp(-k*start),C=1+tau*background;
 if(!(k>0))return (u+background)*duration/(1+tau*(u+background));
 if(!(tau>0))return integratedHazard(u,background,k,duration);
 const loss=-Math.expm1(-k*duration),v=u*(1-loss);
 return background*duration/C+Math.log1p(tau*u*loss/(C+tau*v))/(tau*C*k);
}
// Native-count likelihood fit. Background is independently measured; source
// amplitude and decay constant are nuisance/target fit parameters.
export function fitHalfLife(rows,backgroundRow,tau,prescale=1){
 const backgroundMid=backgroundRow.N+(prescale-1)/2,b=backgroundMid/(backgroundRow.duration-backgroundMid*tau),first=rows[0];
 if(!(first.N/first.duration>b))throw Error('No source signal');
 let logA=Math.log(Math.max(1,first.N/(first.duration-first.N*tau)-b)),logK=Math.log(Math.LN2/240);
 const objective=(a,k)=>{a=Math.exp(a);k=Math.exp(k);let result=0;for(const r of rows){const expected=expectedCounts(a,b,k,r.start,r.duration,tau),observed=r.N+(prescale-1)/2;result+=expected-observed*Math.log(Math.max(expected,1e-12));}return result;};
 // A two-parameter pattern search is deterministic and needs no hidden bounds.
 let stepA=.8,stepK=.8,best=objective(logA,logK);
 for(let i=0;i<220;i++){let improved=false;for(const [da,dk]of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]]){const a=logA+da*stepA,k=logK+dk*stepK;if(k<Math.log(1e-6)||k>Math.log(1)||a<-10||a>22)continue;const value=objective(a,k);if(value<best){best=value;logA=a;logK=k;improved=true;}}if(!improved){stepA*=.5;stepK*=.5;}if(Math.max(stepA,stepK)<1e-7)break;}
 const A=Math.exp(logA),k=Math.exp(logK);return {T_half:Math.LN2/k,amplitude:A,background:b,decay:k,expected:rows.map(r=>expectedCounts(A,b,k,r.start,r.duration,tau)),loss:best};
}

// For short count windows the inverse renewal response preserves a single
// exponential plus a constant component. Fit the offset rather than assume
// shuttered ambient counts remove a long-lived isotope inside the source.
export function fitOffsetDecay(rows,tau,interval,arithmetic=[]){
 const calc=(expression,value,columns={})=>{arithmetic.push({expression,value,...columns});return value;};
 const y=rows.map(r=>calc(`${r.N}/(${r.duration}-${r.N}*${tau})`,r.N/(r.duration-r.N*tau)));
 const n=y.length,sy=y.reduce((a,b)=>a+b,0),yy=y.reduce((a,b)=>a+b*b,0);
 const objective=q=>{
  const xs=y.map((_,i)=>q**i),sx=xs.reduce((a,b)=>a+b,0),xx=xs.reduce((a,b)=>a+b*b,0),xy=xs.reduce((a,b,i)=>a+b*y[i],0);
  const power='('+q.toPrecision(10)+'^x)';
  const expression='sum(y^2)-(sum('+power+'^2)*sum(y)^2-2*sum('+power+')*sum(y)*sum('+power+'*y)+'+n+'*sum('+power+'*y)^2)/('+n+'*sum('+power+'^2)-sum('+power+')^2)';
  return calc(expression,yy-(xx*sy*sy-2*sx*sy*xy+n*xy*xy)/(n*xx-sx*sx),{x:y.map((_,i)=>i),y});
 };
 let qBest=.5,best=Infinity;
 for(let i=0;i<=50;i++){const q=.25+i*.013,value=objective(q);if(value<best){best=value;qBest=q;}}
 for(const step of [.001,.0001,.00001]){
  const centre=qBest;for(let i=-10;i<=10;i++){const q=centre+i*step;if(q<=0||q>=1)continue;const value=objective(q);if(value<best){best=value;qBest=q;}}
 }
 const T_half=calc(`-${interval}*ln(2)/ln(${qBest.toPrecision(12)})`,-interval*Math.LN2/Math.log(qBest));
 return {T_half,q:qBest,rates:y,loss:best,observation:'Native integrated counts and timer; independent marked dead time. Source constant fitted from the time series.'};
}
