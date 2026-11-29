// Synthetic photoelectric world: the effective h is a configurable constitutive
// parameter. Geometry, photon absorption, transport loss and electric collection
// determine current; no stopping-voltage table or precomputed I-V curve is used.
export const C=299792458,E_CHARGE=1.602176634e-19;
export const LINES=[365,404.7,435.8,546.1,577];
export const RANGES=[.01,.1,1,10,100];
const quadratures=new Map();
export function gauss(n){if(quadratures.has(n))return quadratures.get(n);const nodes=[];for(let i=1;i<=n;i++){let z=Math.cos(Math.PI*(i-.25)/(n+.5)),p=0,derivative=0;for(let k=0;k<30;k++){let a=1,b=z;for(let j=2;j<=n;j++){const c=((2*j-1)*z*b-(j-1)*a)/j;a=b;b=c;}p=b;derivative=n*(z*b-a)/(z*z-1);const next=z-p/derivative;if(Math.abs(next-z)<1e-15){z=next;break;}z=next;}nodes.push({x:(z+1)/2,w:1/((1-z*z)*derivative*derivative)});}quadratures.set(n,nodes);return nodes;}
export function holes(angle,count,radius,centreY){const a=angle*Math.PI/180;return Array.from({length:count},(_,i)=>{const t=a+i*2*Math.PI/count;return {y:centreY-radius*Math.cos(t),z:180-radius*Math.sin(t)};});}
export function traceLight(s,n=192){
 const ap=holes(s.apertureAngle,3,18,18),filters=holes(s.filterAngle,5,32,32),radii=[1,2,4],hist=LINES.map(()=>({a:new Float64Array(64),k:new Float64Array(64),fraction:0})),yaw=s.source.yaw*Math.PI/180,pitch=s.source.pitch*Math.PI/180,axis=[Math.cos(yaw)*Math.cos(pitch),Math.sin(yaw)*Math.cos(pitch),-Math.sin(pitch)],dy=axis[1]/axis[0],dz=axis[2]/axis[0],centreY=s.source.y+130*dy,centreZ=s.source.z+130*dz,radial=gauss(Math.max(12,Math.round(n/4)));
 // Integrate over physical aperture disks, rather than rasterizing their edges.
 // The beam axis passes through the gimbal centre x=280; its exit is on this axis.
 for(let k=0;k<ap.length;k++)for(const q of radial)for(let j=0;j<n;j++){
  const h=ap[k],r=radii[k]*Math.sqrt(q.x),a=(j+.5)*2*Math.PI/n,y=h.y+r*Math.cos(a),z=h.z+r*Math.sin(a);
  if([-3,3].some(dx=>(y+dx*dy-h.y)**2+(z+dx*dz-h.z)**2>radii[k]**2))continue;
  const yf=y+55*dy,zf=z+55*dz,index=filters.findIndex(h=>[-3,3].every(dx=>(yf+dx*dy-h.y)**2+(zf+dx*dz-h.z)**2<7.5**2));if(index<0)continue;
  const ya=y+150*dy,za=z+150*dz,yk=y+152*dy,zk=z+152*dz,ra=Math.hypot(ya,za-180),rk=Math.hypot(yk,zk-180);if(ra>=16||rk>=18)continue;
  const dY=y-centreY,dZ=z-centreZ,perpendicular=dY*dY+dZ*dZ-(axis[1]*dY+axis[2]*dZ)**2,fraction=2/(Math.PI*s.waist*s.waist)*Math.exp(-2*perpendicular/(s.waist*s.waist))*axis[0]*(Math.PI*radii[k]**2*q.w/n)*s.transmissions[index],histogram=hist[index];histogram.fraction+=fraction;histogram.a[Math.min(63,Math.floor(ra/18*64))]+=fraction;histogram.k[Math.min(63,Math.floor(rk/18*64))]+=fraction;
 }
 return hist.map(h=>({fraction:h.fraction,a:Array.from(h.a,(weight,i)=>({r:(i+.5)*18/64,weight})).filter(x=>x.weight),k:Array.from(h.k,(weight,i)=>({r:(i+.5)*18/64,weight})).filter(x=>x.weight)}));
}
export function acceptance(r,shift,radius){if(r+shift<=radius)return 1;if(Math.abs(r-shift)>=radius)return 0;return Math.acos(Math.max(-1,Math.min(1,(r*r+shift*shift-radius*radius)/(2*r*shift))))/Math.PI;}
export function electronLanding(K,mu,voltage,gap){const normal=K*mu*mu,end=normal+voltage;if(K<0||mu<0||mu>1||end<0)return null;const denominator=Math.sqrt(normal)+Math.sqrt(Math.max(0,end));if(denominator===0)return null;return 2*gap*Math.sqrt(Math.max(0,K-normal))/denominator;}
export function collected(Emax,loss,voltage,gap,radius,rings,n=24){
 if(Emax<=0||voltage<=-Emax||!rings.length)return 0;
 const nodes=gauss(n),lo=voltage<0?Math.sqrt(-voltage/Emax):0,weight=rings.reduce((a,b)=>a+b.weight,0),maxR=Math.max(...rings.map(x=>x.r));let result=0;
 for(const u of nodes){const mu=lo+(1-lo)*u.x,mu2=mu*mu,threshold=Math.max(0,-voltage/mu2),tmax=Math.min(24,mu*(Emax-threshold)/loss);if(tmax<=0)continue;
  for(const depth of nodes){const t=tmax*depth.x,K=Emax-loss*t/mu,shift=electronLanding(K,mu,voltage,gap);if(shift===null)continue;let a=1;if(maxR+shift>radius)a=rings.reduce((sum,r)=>sum+r.weight*acceptance(r.r,shift,radius),0)/weight;result+=2*mu*Math.exp(-t)*a*u.w*(1-lo)*depth.w*tmax;}}
 return result;
}
export function currents(s,optics,n=24){let cathode=0,reverse=0;for(let i=0;i<LINES.length;i++){const h=optics[i];if(h.fraction<1e-15)continue;const energy=s.h*C/(LINES[i]*1e-9),flux=s.linePower[i]*1e-6*h.fraction/energy,ev=energy/E_CHARGE;cathode+=E_CHARGE*flux*s.filmTransmission*s.yield*collected(ev-s.phi,s.loss,s.voltage,2,16,h.k,n)*1e9;reverse+=E_CHARGE*flux*(1-s.filmTransmission)*s.anodeYield*collected(ev-s.anodeWork,s.anodeLoss,-s.voltage,2,18,h.a,n)*1e9;}return {cathode,reverse,photo:cathode-reverse,dark:s.leak*s.voltage};}
export function voltageReading(s){return Math.round(((s.calibration?0:s.voltage)+(s.voltageZero??0))*10000)/10000;}
export function currentReading(s){const range=RANGES[s.range],resolution=s.instrument.meter==='analog'?range/100:Math.max(.00001,range/100000),value=Math.round(s.meter/resolution)*resolution;return {value,range,resolution,overload:Math.abs(s.meter)>range};}
export function fitLine(points){const n=points.length,x=points.reduce((a,b)=>a+b.x,0)/n,y=points.reduce((a,b)=>a+b.y,0)/n;let top=0,bottom=0;for(const p of points){top+=(p.x-x)*(p.y-y);bottom+=(p.x-x)**2;}const slope=top/bottom;return {slope,intercept:y-slope*x};}
// An author analysis of the observed near-threshold curve, independent of the
// world's absorption/transport/anode parameters. Quadratic sqrt(I) extrapolation.
export function estimateCutoff(samples,baseline){
 const points=samples.map(p=>({x:p.voltage,y:Math.sqrt(Math.max(0,p.current-baseline.slope*p.voltage-baseline.intercept))})).filter(p=>p.y>0);if(points.length<4)throw Error('Too few positive near-threshold readings');const x0=points[0].x,A=Array.from({length:3},()=>[0,0,0]),b=[0,0,0];for(const p of points){const v=[1,p.x-x0,(p.x-x0)**2];for(let i=0;i<3;i++){b[i]+=v[i]*p.y;for(let j=0;j<3;j++)A[i][j]+=v[i]*v[j];}}
 for(let i=0;i<3;i++){let pivot=i;for(let j=i+1;j<3;j++)if(Math.abs(A[j][i])>Math.abs(A[pivot][i]))pivot=j;[A[i],A[pivot]]=[A[pivot],A[i]];[b[i],b[pivot]]=[b[pivot],b[i]];const d=A[i][i];for(let j=i;j<3;j++)A[i][j]/=d;b[i]/=d;for(let k=0;k<3;k++)if(k!==i){const a=A[k][i];for(let j=i;j<3;j++)A[k][j]-=a*A[i][j];b[k]-=a*b[i];}}
 const [c,d,e]=b,disc=d*d-4*e*c;if(!(disc>=0))throw Error('No extrapolated threshold');const roots=Math.abs(e)<1e-10?[-c/d]:[(-d+Math.sqrt(disc))/(2*e),(-d-Math.sqrt(disc))/(2*e)];const root=roots.filter(v=>v+x0<=points[0].x+.005).sort((a,b)=>Math.abs(a)-Math.abs(b))[0];if(!Number.isFinite(root))throw Error('Threshold extrapolation failed');return -(x0+root);
}
