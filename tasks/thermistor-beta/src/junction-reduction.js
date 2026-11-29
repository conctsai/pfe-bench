import {G} from './geometry.js';

// Only publicly engraved source/standard/load values are used here.
// No manufactured diode parameters, lead resistance or NTC targets are imported.
export function bridgePoint(mV,loadOhm=G.detectorLoadOhm) {
 const v=mV/1000,R=G.r0Ohm,V=G.sourceV;
 const referenceV=(V+R/loadOhm*v)/2,armV=referenceV+v;
 const currentA=(V-armV)/R-v/loadOhm;
 if(!(currentA>0))throw Error('Nonpositive observed probe current');
 return {armV,currentA};
}
export function inferredDiodeDrop(currentA,fit) {
 return fit.alphaV*Math.log1p(currentA/Math.exp(fit.logIs));
}
function armEstimates(pair,fit,loadOhm) {
 const {armV,currentA:I}=bridgePoint(pair.bridgeMV,loadOhm);
 const alpha=fit.alphaV,Is=Math.exp(fit.logIs),u=pair.diodeMV/1000;
 const A1=(armV-alpha*Math.log1p(I/Is))/I;
 const id=Is*Math.expm1(u/alpha),total=id+u/loadOhm;
 const A2=(G.sourceV-u)/total-G.r0Ohm;
 const dI=-1/G.r0Ohm-1.5/loadOhm,dN=1+G.r0Ohm/(2*loadOhm);
 // dA/dV for each *independent native indication*, in ohm/volt.
 const J1=(dN-dI*(A1+alpha/(I+Is)))/I;
 const J2=-1/total-(G.sourceV-u)*((id+Is)/alpha+1/loadOhm)/(total*total);
 return {A1,A2,J1,J2};
}
export function linearArmOhm(pair,fit,loadOhm=G.detectorLoadOhm) {
 const {A1,A2,J1,J2}=armEstimates(pair,fit,loadOhm);
 // Same voltage resolution in both modes. Fuse independent arm estimates by
 // inverse propagated variance, rather than pretending the BRIDGE value is exact.
 return (A1*J2*J2+A2*J1*J1)/(J1*J1+J2*J2);
}
function residuals(pairs,x,loadOhm) {
 const alpha=x[0]*.05,logIs=x[1];
 if(!(alpha>.01 && alpha<.10 && logIs>-40 && logIs<-8))return null;
 const out=[];
 for(const pair of pairs) {
  const {A1,A2,J1,J2}=armEstimates(pair,{alphaV:alpha,logIs},loadOhm);
  if(!(A1>0))return null;
  // Errors in both voltage inputs are propagated. The resistor is on D1 in
  // the second topology; neither indicated voltage is an unloaded diode drop.
  out.push((A1-A2)/Math.hypot(J1,J2));
 }
 return out;
}
const cost=r=>r?r.reduce((s,x)=>s+x*x,0):Infinity;

// A two-parameter calibration using only paired native readings. Normal cold
// and warm pairs may supplement the two independent short/isolated pairs.
// Every residual consists solely of log, exp and arithmetic (calculator-legal).
export function fitJunction(pairs,loadOhm=G.detectorLoadOhm) {
 if(pairs.length<2)throw Error('Insufficient independent junction observations');
 let best=null;
 for(const start of [[.9,-20],[.6,-20],[1.2,-17],[.9,-23]]) {
  let x=[...start],r=residuals(pairs,x,loadOhm);
  if(!r)continue;
  let iterations=0;
  for(;iterations<40;iterations++) {
   const h=1e-4,ra=residuals(pairs,[x[0]+h,x[1]],loadOhm),rz=residuals(pairs,[x[0],x[1]+h],loadOhm);
   if(!ra || !rz)break;
   let aa=0,az=0,zz=0,ar=0,zr=0;
   for(let i=0;i<r.length;i++) {
    const a=(ra[i]-r[i])/h,z=(rz[i]-r[i])/h;
    aa+=a*a;az+=a*z;zz+=z*z;ar+=a*r[i];zr+=z*r[i];
   }
   const determinant=aa*zz-az*az;
   if(!(determinant>1e-24))break;
   const da=(-ar*zz+zr*az)/determinant,dz=(-zr*aa+ar*az)/determinant;
   if(Math.max(Math.abs(da),Math.abs(dz))<1e-9)break;
   let accepted=false;
   for(let factor=1;factor>=1/2048;factor/=2) {
    const trial=[x[0]+factor*da,x[1]+factor*dz],rr=residuals(pairs,trial,loadOhm);
    if(cost(rr)<cost(r)) {x=trial;r=rr;accepted=true;break;}
   }
   if(!accepted)break;
  }
  if(!best || cost(r)<best.cost)best={alphaV:x[0]*.05,logIs:x[1],cost:cost(r),iterations,
   maxVoltageResidual:Math.max(...r.map(Math.abs))};
 }
 if(!best)throw Error('No physical junction calibration fit');
 return best;
}
