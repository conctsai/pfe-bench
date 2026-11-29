import {activeSpan} from './geometry.js';
// SI dynamics. Modes are coefficients of sin(n pi x/L), positive displacement upward.
export const G=9.80665,MODES=32,EXPOSURE=1/8;
export function modalParameters(s,count=MODES){
 const L=activeSpan(s),T=s.mass*G,mu=s.mu,c=Math.sqrt(T/mu),x=.045,w=.012,B=s.B??0;
 return Array.from({length:count},(_,i)=>{const n=i+1,k=n*Math.PI/L,b=2*(Math.cos(k*(x-w/2))-Math.cos(k*(x+w/2)))/(mu*L*w*k);return {omega:B?Math.sqrt((T*k*k+B*k**4)/mu):k*c,gamma:s.damping,force:(s.power?s.drive:0)*b};});
}
export function stepMode(q,v,p,omega,phase,dt){
 const a=p.omega*p.omega-omega*omega,b=2*p.gamma*omega,den=a*a+b*b,C=den?p.force*a/den:0,D=den?-p.force*b/den:0;
 const particular=t=>{const ph=phase+omega*t;return [C*Math.sin(ph)+D*Math.cos(ph),omega*(C*Math.cos(ph)-D*Math.sin(ph))];};
 const [p0,v0]=particular(0),u=q-p0,w=v-v0,beta=Math.sqrt(Math.max(0,p.omega*p.omega-p.gamma*p.gamma)),e=Math.exp(-p.gamma*dt),cos=Math.cos(beta*dt),sin=Math.sin(beta*dt),B=(w+p.gamma*u)/beta;
 const uh=e*(u*cos+B*sin),vh=e*((-p.gamma*u+beta*B)*cos+(-p.gamma*B-beta*u)*sin),[pt,vt]=particular(dt);return [uh+pt,vh+vt];
}
export function evolve(q,v,params,frequency,phase,dt){const next=params.map((p,i)=>stepMode(q[i]??0,v[i]??0,p,2*Math.PI*frequency,phase,dt));return {q:next.map(x=>x[0]),v:next.map(x=>x[1])};}
export function displacement(q,u){let y=0;for(let i=0;i<q.length;i++)y+=q[i]*Math.sin((i+1)*Math.PI*u);return y*1000;}
export function sag(s,u){
 const L=activeSpan(s),T=s.mass*G,q=s.mu*G;
 const parabola=-q*L*L*u*(1-u)/(2*T);
 if(!s.B)return parabola*1000;
 const k=L*Math.sqrt(T/s.B);
 const correction=Math.expm1(-k*u)*Math.expm1(-k*(1-u))/(1+Math.exp(-k));
 return (parabola+q*s.B/T**2*correction)*1000;
}
export function energy(q,v,params,s){const modalMass=s.mu*activeSpan(s)/2;return q.reduce((sum,x,i)=>sum+.5*modalMass*(v[i]**2+params[i].omega**2*x*x),0);}
export function nativeFrequency(s){return Math.round(s.frequency*100)/100;}
// Author-only optical readout: same actual exposure samples as the rendered string,
// rounded to a 0.1 mm estimate against the native millimetre grid. No target is used.
export function observedAmplitude(s){const u=.5,ys=s.exposure.map(q=>displacement(q,u));return Math.round((Math.max(...ys)-Math.min(...ys))*5)/10;}

const SITES=24;
const sine=Array.from({length:SITES-1},(_,j)=>Array.from({length:MODES},(_,n)=>
 Math.sin((j+1)*(n+1)*Math.PI/SITES)));
export function observedModeAmplitude(s,n){
 if(!Number.isInteger(n)||n<1||n>=SITES)throw Error('Unsupported optical mode');
 if(!s.exposureReading)return 0;
 const resting=sine.map((_,i)=>sag(s,(i+1)/SITES));
 const {duration,frequency}=s.exposureReading;
 const data=s.exposure.map((frame,j)=>{
  let coordinate=0;
  for(const [i,weights]of sine.entries()){
   const z=frame.reduce((sum,x,k)=>sum+x*weights[k]*1000,resting[i]);
   coordinate+=Math.round(z*20)/20*weights[n-1]*2/SITES;
  }
  const t=Math.max(0,duration-EXPOSURE+j*EXPOSURE/128);
  const p=2*Math.PI*frequency*(t-duration);
  return [Math.cos(p),Math.sin(p),coordinate];
 });
 const mean=[0,1,2].map(i=>data.reduce((sum,row)=>sum+row[i],0)/data.length);
 let cc=0,ss=0,cs=0,cy=0,sy=0;
 for(const row of data){
  const [c,s,y]=row.map((x,i)=>x-mean[i]);
  cc+=c*c;ss+=s*s;cs+=c*s;cy+=c*y;sy+=s*y;
 }
 const det=cc*ss-cs*cs;
 if(det<1e-10)return 0;
 const A=(cy*ss-sy*cs)/det,B=(sy*cc-cy*cs)/det;
 return Math.round(Math.hypot(A,B)*50)/50;
}
