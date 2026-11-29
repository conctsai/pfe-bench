// Human/reference data reduction. No world, material constants or hidden nodes.
// Geometry arguments are the dimensions printed on the physical certificate.
export function profileWeights(g) {
 const A=Math.PI*(g.diameter/2)**2,hole=Math.PI*((g.heaterBore/2)**2+(g.probeBore/2)**2),dz=g.height/4;
 const volumes=Array.from({length:4},(_,i)=>A*dz-hole*Math.max(0,(i+1)*dz-Math.max(i*dz,g.height-g.boreDepth)));
 const total=volumes.reduce((a,b)=>a+b,0),f=volumes.map(v=>v/total);
 // Composite midpoint quadrature: the lower half is sampled at its midpoint.
 // The small blind-hole volume correction uses the adjacent lower sample.
 return [2*f[0],f[1]-f[0],f[2],f[3]];
}
export function scanDepths(g) {
 const datum=g.height+g.freeGap+g.bulbLength/2;
 return [g.height/4,3*g.height/8,5*g.height/8,7*g.height/8].map(z=>Number((datum-z).toFixed(1)));
}
export function interpolate(rows,t,key='T') {
 if(t<rows[0].t-1e-6||t>rows.at(-1).t+1e-6)throw Error('Temperature scan does not bracket the observation');
 let i=1;while(i<rows.length-1&&rows[i].t<t)i++;
 const a=rows[i-1],b=rows[i];return a[key]+(b[key]-a[key])*(t-a.t)/(b.t-a.t||1);
}
export function coolingSlope(rows,ambient) {
 const x=rows.map(r=>r.t),y=rows.map(r=>Math.log(r.T-ambient)),mx=x.reduce((a,b)=>a+b,0)/x.length,my=y.reduce((a,b)=>a+b,0)/y.length;
 const D=x.reduce((a,t)=>a+(t-mx)**2,0),k=-x.reduce((a,t,i)=>a+(t-mx)*(y[i]-my),0)/D;
 const amplitude=Math.exp(my+k*mx),residual=Math.max(...rows.map(r=>Math.abs(r.T-ambient-amplitude*Math.exp(-k*r.t))));
 return {k,residual,amplitude};
}
export function temperatureSlopeInterval(rows,ambient,epsilon) {
 // Intersection of all straight-line bands in log(T-room): deterministic
 // native quantization bounds, not invented Gaussian measurement noise.
 let lo=-Infinity,hi=Infinity;
 for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++) {
  const a=rows[i],b=rows[j],dt=b.t-a.t;if(dt<=0)continue;
  lo=Math.max(lo,(Math.log(a.T-ambient-epsilon)-Math.log(b.T-ambient+epsilon))/dt);
  hi=Math.min(hi,(Math.log(a.T-ambient+epsilon)-Math.log(b.T-ambient-epsilon))/dt);
 }
 return [lo,hi];
}
export function nativeSlopeBound(rows,ambient,epsilon) {
 const mt=rows.reduce((s,r)=>s+r.t,0)/rows.length,D=rows.reduce((s,r)=>s+(r.t-mt)**2,0);
 const temperature=rows.reduce((s,r)=>{const v=r.T-ambient;return s+Math.abs(r.t-mt)*Math.max(Math.log((v+epsilon)/v),Math.log(v/(v-epsilon)));},0)/D;
 const k=coolingSlope(rows,ambient).k,room=Math.max(Math.abs(coolingSlope(rows,ambient-.005).k-k),Math.abs(coolingSlope(rows,ambient+.005).k-k));
 return temperature+room+2*.01/(rows.at(-1).t-rows[0].t)*Math.abs(k);
}
export function mixingNativeBound(rows,inputs,fit) {
 const {hot,initial,ambient,mass,waterMass,cupCapacity,resolution=.01,tailSpan=40,massUncertainty=.00005}=inputs;
 const tail=rows.filter(r=>r.t>=rows.at(-1).t-tailSpan&&r.T>ambient+.1),eps=resolution/2;
 const boxDk=nativeSlopeBound(tail,ambient,eps),band=temperatureSlopeInterval(tail,ambient,eps+.005),C0=waterMass*4184+cupCapacity,dC=4184*.00005+.05;
 // Once an exponential tail is supported, intersect every rounded-reading
 // band. Unlike an independent worst-case perturbation of each regression
 // ordinate, these data must all describe the same cooling curve. No random
 // noise, extra resolution or hidden coefficient is supplied.
 const bandDk=band[0]<=band[1]?Math.max(Math.abs(fit.k-band[0]),Math.abs(fit.k-band[1]))+2*.01/tailSpan*fit.k:Infinity;
 const dk=Math.min(boxDk,bandDk);
 const dx=eps+dk*Math.abs(fit.integral)+fit.k*((rows.at(-1).t-rows[0].t)*(eps+.005)+.02*Math.max(...rows.map(r=>Math.abs(r.T-ambient))));
 const x=fit.final+fit.correction;
 const upper=(C0+dC)*(x+dx-initial+eps)/((mass-massUncertainty)*(hot-eps-x-dx));
 const lower=(C0-dC)*(x-dx-initial-eps)/((mass+massUncertainty)*(hot+eps-x+dx));
 const boxDx=dx+(boxDk-dk)*Math.abs(fit.integral),boxUpper=(C0+dC)*(x+boxDx-initial+eps)/((mass-massUncertainty)*(hot-eps-x-boxDx)),boxLower=(C0-dC)*(x-boxDx-initial-eps)/((mass+massUncertainty)*(hot+eps-x+boxDx));
 return {nativeIndependentBoxBound:Math.max(boxUpper-fit.c,fit.c-boxLower)/fit.c,nativeUsesExponentialBands:bandDk<boxDk,nativeRelativeBound:Math.max(upper-fit.c,fit.c-lower)/fit.c,nativeInterval:[lower,upper],coolingBand:band,tailFitResidualK:coolingSlope(tail,ambient).residual,tailSlopeDriftRelative:Math.abs(coolingSlope(tail.slice(0,Math.ceil(tail.length/2)),ambient).k-coolingSlope(tail.slice(Math.floor(tail.length/2)),ambient).k)*Math.abs(fit.integral)*(1/(x-initial)+1/(hot-x))};
}
export function estimateSpatialElectrical(rows,stations,inputs) {
 const {mass,heaterCapacity,probeCapacity,ambient,geometry}=inputs,weights=profileWeights(geometry);
 const series=[0,1,2,3].map(id=>stations.filter(r=>r.station===id));
 const t0=Math.max(...series.map(a=>a[0].t)),tf=Math.min(...series.map(a=>a.at(-1).t));
 const profile=t=>series.map(a=>interpolate(a,t)),mean=t=>profile(t).reduce((v,T,i)=>v+weights[i]*T,0);
 const off=rows.find((r,i)=>i>0&&r.off&&!rows[i-1].off);if(!off)throw Error('No measured power-off boundary');
 const times=[...new Set([t0,...rows.filter(r=>r.t>t0&&r.t<tf).map(r=>r.t),tf])].sort((a,b)=>a-b);
 const curve=times.map(t=>({t,T:mean(t)}));let integral=0,Q=0,energyBound=0;
 for(let i=1;i<curve.length;i++)integral+=(curve[i].t-curve[i-1].t)*((curve[i].T+curve[i-1].T)/2-ambient);
 for(let i=1;i<rows.length;i++) {
  const a=rows[i-1],b=rows[i],dt=b.t-a.t,L=Math.max(a.t,t0),R=Math.min(b.t,tf);if(dt<=0||R<=L)continue;
  const P=t=>a.V*a.I+(b.V*b.I-a.V*a.I)*(t-a.t)/dt;
  Q+=(R-L)*(P(L)+P(R))/2;
  energyBound+=(R-L)*(.005*Math.max(a.I,b.I)+.0005*Math.max(a.V,b.V)+.005*.0005);
 }
 const tail=curve.filter(r=>r.t>=Math.max(off.t+60,tf-96)),fit=coolingSlope(tail,ambient),k=Math.max(0,fit.k);
 const delta=mean(tf)-mean(t0),correction=k*integral,totalCapacity=Q/(delta+correction),add=heaterCapacity+probeCapacity;
 const c=(totalCapacity-add)/mass;
 const eps=.005*weights.reduce((a,v)=>a+Math.abs(v),0)+.001;
 const dk=nativeSlopeBound(tail,ambient,eps);
 const dx=2*eps+dk*Math.abs(integral)+k*(tf-t0)*(eps+.005);
 const dQ=energyBound+.01*Math.max(...rows.map(r=>r.V*r.I)),D=delta+correction;
 const nativeUpper=((Q+dQ)/(D-dx)-add+.1)/(mass-.00005),nativeLower=((Q-dQ)/(D+dx)-add-.1)/(mass+.00005);
 const nativeRelative=Math.max(nativeUpper-c,c-nativeLower)/c;
 const early=coolingSlope(tail.filter(r=>r.t<=tf-48),ambient).k,late=coolingSlope(tail.filter(r=>r.t>=tf-48),ambient).k;
 const endProfile=profile(tf),profileSpan=Math.max(...endProfile)-Math.min(...endProfile);
 return {c,Q,k,integral,delta,correction,totalCapacity,t0,tf,powerOff:off.t,weights,profileSpan,
  tailResidual:fit.residual,tailSlopes:[early,late],tailSlopeDriftRelative:Math.abs(early-late)*Math.abs(integral/(delta+correction)),nativeRelativeBound:nativeRelative,
  addendaRelativeBound:probeCapacity/Math.max(1,totalCapacity-add)+heaterCapacity*profileSpan/Q,
  withoutLoss:(Q/delta-add)/mass,curve};
}
