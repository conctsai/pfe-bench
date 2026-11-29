// Calculator-sized independent reduction. Inputs are acquired X,t and printed
// c,m only. Uses A's recoil plus momentum, with B independently seen at rest.
// All regressions reduce to sums and a 2x2 solve; no apparatus imports.
export function reduceByRecoil(before,after,calibration) {
 const g=1000*calibration[0].coefficientNSpM/calibration[0].massG;
 const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
 const sum=a=>a.reduce((s,x)=>s+x,0);
 const t0=mean(after.map(p=>p.t)),t=after.map(p=>p.t-t0),z=t.map(t=>Math.exp(-g*t));
 const xm=mean(after.map(p=>p.xA)),zm=mean(z),tm=mean(t);
 const T=t.map(x=>x-tm),Z=z.map(x=>x-zm),X=after.map(p=>p.xA-xm);
 const tt=sum(T.map(x=>x*x)),zz=sum(Z.map(x=>x*x)),tz=sum(T.map((x,i)=>x*Z[i]));
 const tx=sum(T.map((x,i)=>x*X[i])),zx=sum(Z.map((x,i)=>x*X[i]));
 const det=tt*zz-tz*tz;if(!(det>1e-12))throw Error('Unresolved recoil curvature');
 const L=(tx*zz-zx*tz)/det,E=(zx*tt-tx*tz)/det,C=xm-L*tm-E*zm;
 // The constant journal force reverses with A, so the pre-impact linear
 // coefficient is -L, while the calibrated exponential rate is unchanged.
 const zb=before.map(p=>Math.exp(-g*(p.t-t0))),yb=before.map(p=>p.xA+L*(p.t-t0));
 const zbm=mean(zb),ybm=mean(yb);
 const Eb=sum(zb.map((z,i)=>(z-zbm)*(yb[i]-ybm)))/sum(zb.map(z=>(z-zbm)**2));
 const Cb=ybm-Eb*zbm;
 const gap=t=>Cb-C-2*L*(t-t0)+(Eb-E)*Math.exp(-g*(t-t0));
 let lo=before.at(-1).t,hi=after[0].t;
 if(gap(lo)*gap(hi)>0)throw Error('Measured branches do not bracket their intersection');
 const sign=gap(lo);
 for(let i=0;i<32;i++) {const m=(lo+hi)/2;if(gap(m)*sign>0)lo=m;else hi=m;}
 const tc=(lo+hi)/2,u=-L-g*Eb*Math.exp(-g*(tc-t0)),v=L-g*E*Math.exp(-g*(tc-t0));
 const ratio=calibration[0].massG/calibration[1].massG;
 return {e:ratio-(1+ratio)*v/u,contactTimeS:tc,uA:u/1000,vA:v/1000,
  journalAccelerationMMPS2:g*L,coefficients:{t0,C,L,E,Cb,Eb}};
}
