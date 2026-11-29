import {TX,FORMS,axis,receiverCenter,TIME,VOLT} from './geometry.js';
export const TAU=2*Math.PI;
const mul=(a,b)=>[a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]];
const polar=(r,a)=>[r*Math.cos(a),r*Math.sin(a)];
export const sourceAt=(s,t)=>s.sourceHistory.findLast(h=>h.time<=t)??s.sourceHistory[0];
export function sourcePhase(s,t){const h=sourceAt(s,t);return h.phase+TAU*h.frequency*(t-h.time);}
function transducer(s,f){const u=f/s.medium.resonance,Q=s.medium.Q,a=1-u*u,b=u/Q,d=Q*(a*a+b*b);return [a/d,-b/d];}
// Gauss-Legendre integration in r^2 and periodic trapezoidal integration in
// angle. Weights sum to one, so the receiver averages its physical aperture.
export function diskNodes(radius,n=128){const nr=Math.ceil(Math.sqrt(n/4)),nt=4*nr,nodes=[];for(let i=0;i<nr;i++){let x=Math.cos(Math.PI*(i+.75)/(nr+.5)),derivative;for(let j=0;j<20;j++){let p0=1,p1=x;for(let k=2;k<=nr;k++){const p=((2*k-1)*x*p1-(k-1)*p0)/k;p0=p1;p1=p;}derivative=nr*(x*p1-p0)/(x*x-1);const d=p1/derivative;x-=d;if(Math.abs(d)<1e-15)break;}const r=radius*Math.sqrt((x+1)/2),w=1/((1-x*x)*derivative**2)/nt;for(let j=0;j<nt;j++){const a=TAU*j/nt;nodes.push([r*Math.cos(a),r*Math.sin(a),w]);}}return nodes;}
export function propagationGeometry(s,n=128){
 const spec=FORMS[s.instrument.kind],nodes=diskNodes(spec.aperture,n),{n:normal,u,v}=axis(s),center=receiverCenter(s),tx=[TX[0]+9,TX[1],TX[2]],rx=center.map((x,i)=>x+9*normal[i]),R=Math.hypot(...rx.map((x,i)=>x-tx[i]))/1000,paths=[];
 let minPath=Infinity,maxPath=0;for(const [ay,az,aw]of nodes)for(const [by,bz,bw]of nodes){const a=[tx[0],tx[1]+ay,tx[2]+az],b=rx.map((x,i)=>x+u[i]*by+v[i]*bz),d=b.map((x,i)=>(x-a[i])/1000),r=Math.hypot(...d),cosT=Math.max(0,d[0]/r),cosR=Math.max(0,-normal.reduce((t,x,i)=>t+x*d[i],0)/r);paths.push({r,w:cosT*cosR*aw*bw/r});minPath=Math.min(minPath,r);maxPath=Math.max(maxPath,r);}
 const offset=s.knobs.lateral**2+s.knobs.height**2,reflect=s.medium.reflection*normal[0]**2*Math.exp(-offset/(2*spec.aperture**2));
 return {time:s.time,R,paths,reflect,minDelay:minPath/s.medium.c,maxDelay:(maxPath+22*R)/s.medium.c,cache:new Map()};
}
export function transfer(s,g,f){
 if(g.cache.has(f))return g.cache.get(f);const k=TAU*f/s.medium.c,alpha=s.medium.attenuation*(f/35000)**2;let a=0,b=0;
 for(const p of g.paths){const amp=p.w*Math.exp(-alpha*p.r);a+=amp*Math.cos(-k*p.r);b+=amp*Math.sin(-k*p.r);}
 let echoes=[0,0];for(let j=0;j<12;j++){const q=polar(g.reflect**j*Math.exp(-alpha*2*j*g.R),-k*2*j*g.R);echoes=[echoes[0]+q[0],echoes[1]+q[1]];}
 const h=transducer(s,f),out=mul(mul(mul([a,b],echoes),mul(h,h)),polar(.12,s.medium.phaseOffset));g.cache.set(f,out);return out;
}
export function referenceVoltage(s,t){return sourceAt(s,t).on?Math.sin(sourcePhase(s,t)):0;}
export function receiveVoltage(s,t){
 const g=s.geometryHistory.findLast(g=>g.time<=t)??s.geometryHistory[0],late=sourceAt(s,t-g.minDelay),early=sourceAt(s,t-g.maxDelay);
 if(late===early){if(!late.on)return 0;const z=transfer(s,g,late.frequency),phase=late.phase+TAU*late.frequency*(t-late.time);return z[0]*Math.sin(phase)+z[1]*Math.cos(phase);}
 // On a source transition, every path retains its own retarded emission time.
 let out=0;const hcache=new Map();for(const p of g.paths)for(let j=0;j<12;j++){const L=p.r+2*j*g.R,t0=t-L/s.medium.c,hist=sourceAt(s,t0);if(!hist.on)continue;let h=hcache.get(hist.frequency);if(!h){const q=transducer(s,hist.frequency);h=mul(mul(q,q),polar(.12,s.medium.phaseOffset));hcache.set(hist.frequency,h);}const phase=sourcePhase(s,t0),alpha=s.medium.attenuation*(hist.frequency/35000)**2;out+=p.w*g.reflect**j*Math.exp(-alpha*L)*(h[0]*Math.sin(phase)+h[1]*Math.cos(phase));}return out;
}
export function capture(s){
 const window=10*TIME[Math.round(s.knobs.timebase)]*1e-6,deadline=s.time-window,f=s.knobs.frequency,phase=sourcePhase(s,deadline),start=sourceAt(s,deadline).on?deadline-((phase%TAU+TAU)%TAU)/(TAU*f):deadline,N=s.instrument.kind==='digital'?1024:1536,vdiv=VOLT[Math.round(s.knobs.gain)],samples=[];
 for(let i=0;i<N;i++){const t=start+window*i/(N-1),x=referenceVoltage(s,t);let y=receiveVoltage(s,t);if(s.instrument.kind==='digital'){const q=8*vdiv/4095;y=Math.max(-2048*q,Math.min(2047*q,Math.round(y/q)*q));}samples.push([t,x,y]);}
 return {samples,start,window,at:s.time};
}
export function traces(s){const v=VOLT[Math.round(s.knobs.gain)],dt=TIME[Math.round(s.knobs.timebase)]*1e-6;if(s.mode==='XY')return [{color:'#80e4a0',points:s.capture.samples.map(r=>[2*r[1],r[2]/v])}];return [{color:'#f0c878',points:s.capture.samples.map(r=>[(r[0]-s.capture.start)/dt-5,2+r[1]])},{color:'#80e4a0',points:s.capture.samples.map(r=>[(r[0]-s.capture.start)/dt-5,-1+r[2]/v])}];}
// Author reading from the same acquired samples plotted on the graticule.
// Cosine is reconstructed from the visible reference trace derivative.
export function readTrace(s){const r=s.capture.samples,omega=TAU*Number(s.knobs.frequency.toFixed(0));let xx=0,cc=0,xc=0,xy=0,cy=0,lo=Infinity,hi=-Infinity;for(let i=1;i<r.length-1;i++){const x=r[i][1],c=(r[i+1][1]-r[i-1][1])/(omega*(r[i+1][0]-r[i-1][0])),y=r[i][2];xx+=x*x;cc+=c*c;xc+=x*c;xy+=x*y;cy+=c*y;lo=Math.min(lo,y);hi=Math.max(hi,y);}const d=xx*cc-xc*xc;if(d<1e-10)return {amplitude:0,phase:null,low:lo,high:hi};const a=(xy*cc-cy*xc)/d,b=(cy*xx-xy*xc)/d;return {amplitude:Math.hypot(a,b),phase:Math.atan2(b,a),low:lo,high:hi};}
