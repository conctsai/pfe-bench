// Offline golden calculation from raw manual scale/stopwatch observations.
// This is not an instrument capability and is never shown or exported to agents.
export function fitOpticalCalibration(points,rest){
 const span=Math.max(...points.map(p=>Math.abs(p.volts-rest.volts)));
 if(span<.01)throw Error('Insufficient optical calibration span');
 // Perspective supplies the tangent shape; infer its scale and origin from
 // the engraved-angle/voltage pairs, rather than fitting graduation noise.
 const rows=[rest,...points].map(p=>({x:Math.tan((p.angle-rest.angle)*Math.PI/180),y:p.volts}));
 const A=Array.from({length:4},()=>[0,0,0,0,0]);
 for(const r of rows){const v=[1,r.x,r.x*r.x,r.x*r.x*r.x];for(let i=0;i<4;i++){for(let j=0;j<4;j++)A[i][j]+=v[i]*v[j];A[i][4]+=v[i]*r.y;}}
 for(let i=0;i<4;i++){let k=i;for(let j=i+1;j<4;j++)if(Math.abs(A[j][i])>Math.abs(A[k][i]))k=j;[A[i],A[k]]=[A[k],A[i]];const d=A[i][i];if(Math.abs(d)<1e-12)throw Error('Insufficient held calibration');for(let j=i;j<5;j++)A[i][j]/=d;for(let j=0;j<4;j++)if(j!==i){const q=A[j][i];for(let k=i;k<5;k++)A[j][k]-=q*A[i][k];}}
 const c=A.map(r=>r[4]),evaluate=x=>c[0]+x*(c[1]+x*(c[2]+x*c[3]));
 return volts=>{let lo=-.8,hi=.8;const ascending=evaluate(hi)>evaluate(lo);for(let k=0;k<52;k++){const mid=(lo+hi)/2;if((evaluate(mid)<volts)===ascending)lo=mid;else hi=mid;}return Math.atan((lo+hi)/2)*180/Math.PI;};
}
export function referenceTimebase(records,zero){
 const crosses=[];
 for(let i=1;i<records.length;i++){
  const a=records[i-1],b=records[i],u=a.volts-zero,v=b.volts-zero;
  if(u<0&&v>=0)crosses.push(a.t+(b.t-a.t)*(-u)/(v-u));
 }
 if(crosses.length<3)throw Error('Insufficient reference-clock observations');
 return (crosses.at(-1)-crosses[0])/(crosses.length-1);
}
export function fitManualSeries(records) {
 const rows=records.map(r=>({t:r.t,q:r.angle*Math.PI/180}));
 const crosses=[];for(let i=1;i<rows.length;i++)if(rows[i-1].q>0&&rows[i].q<=0){const a=rows[i-1],b=rows[i];crosses.push(a.t+(b.t-a.t)*a.q/(a.q-b.q));}
 if(crosses.length<3)throw Error('Insufficient raw angular observations');
 const period=(crosses.at(-1)-crosses[0])/(crosses.length-1),w2=(2*Math.PI/period)**2;
 const bounds=[[.001,.4],[0,2],[0,.15],[.7*w2,1.3*w2],[-.01,.01]];
 const deriv=(q,v,p)=>[v,-p[3]*Math.sin(q)-p[0]*v-p[1]*Math.abs(v)*v-p[2]*Math.tanh(v/.002)];
 // A finite graduation cannot certify the exact angular origin. Infer its
 // residual offset together with the dynamical parameters from the raw trace.
 const residual=p=>{let q=rows[0].q+p[4],v=0,t=rows[0].t,out=[];for(let i=1;i<rows.length;i++){while(t<rows[i].t-1e-10){const h=Math.min(.006,rows[i].t-t),a=deriv(q,v,p),b=deriv(q+h*a[0]/2,v+h*a[1]/2,p),c=deriv(q+h*b[0]/2,v+h*b[1]/2,p),d=deriv(q+h*c[0],v+h*c[1],p);q+=h*(a[0]+2*b[0]+2*c[0]+d[0])/6;v+=h*(a[1]+2*b[1]+2*c[1]+d[1])/6;t+=h;}out.push(q-p[4]-rows[i].q);}return out;};
 const norm=r=>r.reduce((s,x)=>s+x*x,0);
 const solve=(A,b)=>{const n=b.length,m=A.map((r,i)=>[...r,b[i]]);for(let i=0;i<n;i++){let k=i;for(let j=i+1;j<n;j++)if(Math.abs(m[j][i])>Math.abs(m[k][i]))k=j;[m[i],m[k]]=[m[k],m[i]];const f=m[i][i];if(Math.abs(f)<1e-18)return null;for(let j=i;j<=n;j++)m[i][j]/=f;for(let j=0;j<n;j++)if(j!==i){const a=m[j][i];for(let k=i;k<=n;k++)m[j][k]-=a*m[i][k];}}return m.map(r=>r[n]);};
 let best=[.12,.25,.005,w2,0],r=residual(best),score=norm(r),lambda=1e-4;const eps=[1e-4,1e-4,1e-5,1e-3,1e-5];
 for(let it=0;it<65;it++){const J=best.map((_,j)=>{const p=[...best];p[j]+=eps[j];const rr=residual(p);return rr.map((x,i)=>(x-r[i])/eps[j]);});const A=J.map(a=>J.map(b=>a.reduce((s,x,i)=>s+x*b[i],0))),b=J.map(a=>-a.reduce((s,x,i)=>s+x*r[i],0));for(let j=0;j<best.length;j++)A[j][j]+=lambda*Math.max(A[j][j],1e-7);const delta=solve(A,b);if(!delta)break;const p=best.map((x,j)=>Math.max(bounds[j][0],Math.min(bounds[j][1],x+delta[j]))),rr=residual(p),n=norm(rr);if(n<score){const improvement=score-n;best=p;r=rr;score=n;lambda=Math.max(1e-9,lambda/3);if(improvement<1e-13)break;}else lambda*=5;}
 return {gamma:best[0],quadraticAngular:best[1],dryAngular:best[2],frequencySquared:best[3],angularOrigin:best[4],residual:score,samples:rows.length};
}
