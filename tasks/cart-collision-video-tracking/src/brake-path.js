// Analytic paths for a calibrated passive linear brake. SI c/m is s^-1;
// x/v remain mm and mm/s. This module contains no specimen target.
const zero=()=>({a:0,b:0,q:0,c:0,d:0,w:0});
export function dampedFree(x,v,friction,gamma) {
 if(!v) return {...zero(),a:x};
 const terminal=-Math.sign(v)*friction/gamma, amplitude=(v-terminal)/gamma;
 return {...zero(),a:x+amplitude,b:terminal,terms:[{r:-gamma,w:0,c:-amplitude,d:0}]};
}
export function dampedSpring(x,v,equilibrium,omega,gamma) {
 const r=-gamma/2,disc=omega*omega-r*r,y=x-equilibrium,f={...zero(),a:equilibrium};
 if(disc>1e-12) {const w=Math.sqrt(disc);f.terms=[{r,w,c:y,d:(v-r*y)/w}];}
 else if(disc< -1e-12) {
  const s=Math.sqrt(-disc),r1=r+s,r2=r-s,c1=(v-r2*y)/(r1-r2);
  f.terms=[{r:r1,w:0,c:c1,d:0},{r:r2,w:0,c:y-c1,d:0}];
 } else f.terms=[{r,w:0,c:y,d:0,p:v-r*y}]; // exact critically damped limit
 return f;
}
export function termValue(terms,t) {
 return (terms??[]).reduce((s,z)=>s+Math.exp(z.r*t)*
  (z.c*Math.cos(z.w*t)+z.d*Math.sin(z.w*t)+(z.p||0)*t),0);
}
export function termDerivative(terms) {
 return (terms??[]).map(z=>({r:z.r,w:z.w,c:z.r*z.c+z.w*z.d+(z.p||0),
  d:z.r*z.d-z.w*z.c,p:z.r*(z.p||0)}));
}
export function combineTerms(a=[],b=[],scale=-1) {
 const out=[];
 for(const [list,mult] of [[a,1],[b,scale]]) for(const z of list) {
  let dest=out.find(q=>q.r===z.r&&q.w===z.w);
  if(!dest) {dest={r:z.r,w:z.w,c:0,d:0,p:0};out.push(dest);}
  dest.c+=mult*z.c;dest.d+=mult*z.d;dest.p+=mult*(z.p||0);
 }
 return out.filter(z=>z.c||z.d||z.p);
}
function bound(f,lo,hi) {
 const t=Math.max(Math.abs(lo),Math.abs(hi));
 let b=Math.abs(f.a)+Math.abs(f.b)*t+Math.abs(f.q||0)*t*t;
 if(f.w) b+=Math.hypot(f.c,f.d);
 for(const z of f.terms??[]) b+=Math.exp(z.r>=0?z.r*hi:z.r*lo)*(Math.hypot(z.c,z.d)+Math.abs(z.p||0)*t);
 return b;
}
function brackets(f,T,cuts,at) {
 const found=[];
 const add=t=>{if(!found.some(s=>Math.abs(s-t)<5e-10))found.push(t);};
 for(const t of cuts) if(Math.abs(at(f,t))<1e-10) add(t);
 for(let i=1;i<cuts.length;i++) {
  let lo=cuts[i-1],hi=cuts[i],fl=at(f,lo),fh=at(f,hi);
  // A derivative-cut endpoint already classified as zero is the sole root
  // on its monotone interval. Floating cancellation at a tangent must not
  // create two fictitious sign-change roots on either side of that endpoint.
  if(Math.abs(fl)<1e-10||Math.abs(fh)<1e-10||fl*fh>=0)continue;
  for(let n=0;n<80&&hi-lo>2e-12;n++) {
   const mid=(lo+hi)/2,fm=at(f,mid);
   if(fl*fm<=0) hi=mid;else {lo=mid;fl=fm;}
  }
  add((lo+hi)/2);
 }
 return found.sort((a,b)=>a-b);
}
// Real exponential polynomials form an extended Chebyshev system. Roots of
// (exp(-r*t)*f)' split f into same-sign-monotone intervals. Eliminate one
// polynomial degree or one exponential term per recursion, including repeated
// roots at unilateral-contact release. No fixed step or tangent-root sampling.
function realRoots(f,T,at,derivative,depth=0) {
 if(depth>16) throw Error('Unexpected exponential polynomial order');
 const nonzero=(f.terms??[]).filter(z=>z.c||z.p);
 if(!f.a&&!f.b&&!f.q&&!nonzero.length) return [];
 const r=(f.a||f.b||f.q)?0:nonzero[0].r;
 const df=derivative(f);
 const g={...zero(),a:df.a-r*f.a,b:df.b-r*f.b,q:-r*(f.q||0),
  terms:combineTerms(df.terms,nonzero,-r)};
 const cuts=[0,...realRoots(g,T,at,derivative,depth+1).filter(t=>t>1e-11&&t<T-1e-11),T];
 return brackets(f,T,cuts,at);
}
export function exponentialRoots(f,T,at,derivative) {
 if(!f.w&&(f.terms??[]).every(z=>!z.w)) return realRoots(f,T,at,derivative);
 const df=derivative(f),ddf=derivative(df),dddf=derivative(ddf),found=[];
 if(bound(f,0,T)<1e-13) return [0,T];
 let visits=0;
 const add=t=>{if(!found.some(s=>Math.abs(s-t)<5e-10))found.push(Math.max(0,Math.min(T,t)));};
 function visit(lo,hi,fl,fh) {
  if(++visits>100000)throw Error('Oscillatory root isolation failed to converge');
  const mid=(lo+hi)/2,h=(hi-lo)/2,fm=at(f,mid),dm=at(df,mid);
  // Local derivative enclosures retain cancellations near multiple roots.
  const cb=Math.min(bound(ddf,lo,hi),Math.abs(at(ddf,mid))+bound(dddf,lo,hi)*h);
  const sb=Math.min(bound(df,lo,hi),Math.abs(dm)+cb*h);
  if(Math.abs(fm)>sb*h+1e-12)return;
  if(Math.abs(dm)>cb*h+1e-12) {
   for(const t of brackets(f,T,[lo,hi],at))add(t);
   return;
  }
  if(hi-lo<2e-10) {if(Math.abs(fm)<1e-8)add(mid);return;}
  visit(lo,mid,fl,fm);visit(mid,hi,fm,fh);
 }
 visit(0,T,at(f,0),at(f,T));
 return found.sort((a,b)=>a-b);
}
