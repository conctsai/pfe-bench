export function accelerationFromTransit({T,width,start,gate1,gate2}){
 const near=(gate1-start-width/2)/1000,far=(gate2-start-width/2)/1000;
 if(!(T>0&&far>near&&near>0))throw Error('Invalid transit or release position');
 // Use the two entry events and the known rest release coordinate. This
 // avoids magnifying the coarse timer's rounding of the shorter pulse.
 return 2*((Math.sqrt(far)-Math.sqrt(near))/T)**2;
}

// For a level, floating cart with negligible drag, M/a = (M + m + J/r²)/g.
export function fitLoadTrials(trials,pulleyEquivalent){
 if(trials.length<2)throw Error('At least two load observations are required');
 const rows=trials.map(trial=>{
  const {hangingMass}=trial,a=accelerationFromTransit(trial);
  if(!(hangingMass>0))throw Error('Invalid hanging load');
  return {x:hangingMass,y:hangingMass/a};
 });
 const mean=key=>rows.reduce((sum,row)=>sum+row[key],0)/rows.length;
 const x=mean('x'),y=mean('y');
 const variance=rows.reduce((sum,row)=>sum+(row.x-x)**2,0);
 if(variance<1e-6)throw Error('The hanging loads are too similar');
 const slope=rows.reduce((sum,row)=>sum+(row.x-x)*(row.y-y),0)/variance;
 const g=1/slope,m=y*g-x-pulleyEquivalent;
 if(!(g>0&&m>0))throw Error('Load observations do not give a positive solution');
 const fitResidual=Math.sqrt(rows.reduce((sum,row)=>sum+(row.y-y-slope*(row.x-x))**2,0)/rows.length);
 return {g,m,fitResidual};
}

// Maintainer-side inversion of three raw photogate quantities per trial.
// The unknown viscous force is inferred from transit/pulse times, never read
// from the simulator state or supplied as an instrument measurement.
export function fitDampedTrials(trials,pulleyEquivalent){
 const position=(t,a,k)=>k<1e-7?.5*a*t*t:a/k*(t+Math.expm1(-k*t)/k);
 const crossing=(x,a,k)=>{let lo=0,hi=20;for(let j=0;j<56;j++){const t=(lo+hi)/2;if(position(t,a,k)<x)lo=t;else hi=t;}return (lo+hi)/2;};
 const residual=p=>trials.flatMap(r=>{
  const total=p[0]+r.hangingMass+pulleyEquivalent,a=r.hangingMass*p[1]/total,k=p[2]/total;
  const xs=[r.gate1-r.width/2-r.start,r.gate1+r.width/2-r.start,r.gate2-r.width/2-r.start,r.gate2+r.width/2-r.start].map(x=>crossing(x/1000,a,k));
  return [(xs[1]-xs[0]-r.t1)/r.t1,(xs[3]-xs[2]-r.t2)/r.t2,(xs[2]-xs[0]-r.T)/r.T];
 });
 const norm=r=>r.reduce((q,x)=>q+x*x,0);
 const solve=(A,b)=>{const m=A.map((a,i)=>[...a,b[i]]);for(let i=0;i<3;i++){let k=i;for(let j=i+1;j<3;j++)if(Math.abs(m[j][i])>Math.abs(m[k][i]))k=j;[m[k],m[i]]=[m[i],m[k]];const q=m[i][i];if(Math.abs(q)<1e-18)return null;for(let j=i;j<4;j++)m[i][j]/=q;for(let j=0;j<3;j++)if(j!==i){const a=m[j][i];for(let k=i;k<4;k++)m[j][k]-=a*m[i][k];}}return m.map(r=>r[3]);};
 let p=[.3,10,.012],r=residual(p),error=norm(r),damping=1e-5;
 const limits=[[.1,.7],[5,18],[0,.05]],epsilon=[1e-5,1e-4,1e-6];
 for(let i=0;i<100;i++){
  const J=p.map((_,j)=>{const a=[...p];a[j]+=epsilon[j];const q=residual(a);return q.map((x,k)=>(x-r[k])/epsilon[j]);});
  const A=J.map(a=>J.map(b=>a.reduce((sum,x,k)=>sum+x*b[k],0))),b=J.map(a=>-a.reduce((sum,x,k)=>sum+x*r[k],0));
  for(let j=0;j<3;j++)A[j][j]+=damping*Math.max(A[j][j],1e-9);
  const step=solve(A,b);if(!step)break;
  const candidate=p.map((x,j)=>Math.max(limits[j][0],Math.min(limits[j][1],x+step[j]))),next=residual(candidate),e=norm(next);
  if(e<error){const improvement=error-e;p=candidate;r=next;error=e;damping=Math.max(1e-12,damping/3);if(improvement<1e-15)break;}else damping*=8;
 }
 return {m:p[0],g:p[1],drag:p[2],fitResidual:error};
}
