import {H} from './hay-geometry.js';
import {z, divide, clamp} from './hay-physics.js';

export const K = Object.freeze({
 r2Ohm:997.4, r3Ohm:1005.8, leadROhm:8.2, leadLmH:3.4,
 rsScale:1.004, rsOffsetOhm:.48, capCurvature:.035, capDispersion:.022,
 frequencyScale:.997, frequencyOffsetHz:2.3,
 resistanceTC:.00393, inductanceTC:-.0008, capacitanceTC:.00015,
 probeOffsetC:.4, ambientC:32, thermalTauS:45, thermalKPerW:18,
 r2LmH:2.4, r2PF:2200, r3LmH:1.1, r3PF:4700,
 relaxationTauS:.00018, relaxationSlowTauS:.0013, relaxationActivationK:1800,
 loopROhm:.03, loopLuH:30, mutualMH:1.6, fieldRadiusMM:32,
 detectorOhm:100000, detectorPF:100, sourceOhm:47,
 calMV:2, calROhm:100, detectorGain:1.035, detectorZeroMV:.023,
 rangeMV:Object.freeze([1000,100,10,1])
});
export const add=(a,b)=>z(a.re+b.re,a.im+b.im);
export const sub=(a,b)=>z(a.re-b.re,a.im-b.im);
export const mul=(a,b)=>z(a.re*b.re-a.im*b.im,a.re*b.im+a.im*b.re);
export const scale=(a,k)=>z(a.re*k,a.im*k);
export const abs2=a=>a.re*a.re+a.im*a.im;
export const frequency=dial=>K.frequencyScale*dial*(1+.2*(dial/20000)**2)+K.frequencyOffsetHz;
export const couplingMM=x=>K.mutualMH*.001/
 (1+(x/K.fieldRadiusMM)**2)**1.5;

export function ratioArms(w) {
 const arm=(R,L,C)=>{
  const series=z(R,w*L*.001);
  return divide(series,add(z(1),mul(z(0,w*C*1e-12),series)));
 };
 return {z2:arm(K.r2Ohm,K.r2LmH,K.r2PF),z3:arm(K.r3Ohm,K.r3LmH,K.r3PF)};
}

export function dielectricAdmittance(w,temperatureC,cpNF,caNF,cbNF=0) {
 const D=1+K.capacitanceTC*(temperatureC-20);
 const activation=Math.exp(K.relaxationActivationK*(1/(temperatureC+273.15)-1/293.15));
 const tau=K.relaxationTauS*activation,slowTau=K.relaxationSlowTauS*activation;
 const fast=divide(z(0,w*caNF*1e-9*D),z(1,w*tau));
 const slow=divide(z(0,w*cbNF*1e-9*D),z(1,w*slowTau));
 const relaxation=add(fast,slow);
 return {tau,slowTau,fast,slow,relaxation,y:add(z(0,w*cpNF*1e-9*D),relaxation)};
}

export function standards(m) {
 const w=2*Math.PI*frequency(m.frequencyHz);
 const C=m.capUF*m.capScale*1e-6*
  (1+K.capCurvature*(m.capUF/.14-1)+K.capDispersion*((frequency(m.frequencyHz)/1000)**2-1));
 const resistance=K.rsScale*m.rsOhm+K.rsOffsetOhm+m.tanDelta/(w*C);
 return {w,C,zs:z(resistance,-1/(w*C))};
}

export function windingImpedance({L,R,cpNF,caNF=0,cbNF=0,temperatureC,collarMM,frequencyHz}) {
 const w=2*Math.PI*frequency(frequencyHz),dT=temperatureC-20;
 const rw=R*(1+K.resistanceTC*dT),lw=L*.001*(1+K.inductanceTC*dT);
 const M=couplingMM(collarMM),loop=z(K.loopROhm,w*K.loopLuH*1e-6);
 const reflected=divide(z(w*w*M*M),loop);
 const series=add(z(rw,w*lw),reflected);
 const cp=cpNF*1e-9*(1+K.capacitanceTC*dT);
 const dielectric=dielectricAdmittance(w,temperatureC,cpNF,caNF,cbNF);
 const terminal=divide(series,add(z(1),mul(dielectric.y,series)));
 return {series,terminal,reflected,rw,lw,cp,M,dielectric};
}

function solve(matrix,rhs) {
 const a=matrix.map((row,i)=>[...row,rhs[i]]);
 for(let j=0;j<a.length;j++) {
  let p=j;
  for(let i=j+1;i<a.length;i++)if(abs2(a[i][j])>abs2(a[p][j]))p=i;
  [a[j],a[p]]=[a[p],a[j]];
  const divisor=a[j][j];
  for(let k=j;k<=a.length;k++)a[j][k]=divide(a[j][k],divisor);
  for(let i=0;i<a.length;i++)if(i!==j) {
   const factor=a[i][j];
   for(let k=j;k<=a.length;k++)a[i][k]=sub(a[i][k],mul(factor,a[j][k]));
  }
 }
 return a.map(row=>row.at(-1));
}

export function coupledPhasors(m) {
 const {w,zs,C}=standards(m),winding=windingImpedance(m);
 const zx=add(winding.terminal,z(K.leadROhm,w*K.leadLmH*.001));
 const yx=divide(z(1),zx),ys=divide(z(1),zs);
 const {z2,z3}=ratioArms(w);
 const y2=divide(z(1),z2),y3=divide(z(1),z3),y0=z(1/K.sourceOhm);
 const yd=z(1/K.detectorOhm,w*K.detectorPF*1e-12);
 const source=z(m.power?H.sourceRmsV:0);
 // Solve A,B,C together: the source resistance and detector admittance couple
 // the arms. E remains the node between Rs and the lossy capacitor.
 const [a,b,c]=solve([
  [add(add(y0,yx),y3),scale(yx,-1),scale(y3,-1)],
  [scale(yx,-1),add(add(yx,y2),yd),scale(yd,-1)],
  [scale(y3,-1),scale(yd,-1),add(add(y3,ys),yd)]
 ],[mul(y0,source),z(),z()]);
 const ix=mul(sub(a,b),yx),is=mul(c,ys);
 const iw=divide(mul(ix,winding.terminal),winding.series);
 const loopCurrent=divide(mul(z(0,-w*winding.M),iw),z(K.loopROhm,w*K.loopLuH*1e-6));
 const terminalV=mul(ix,winding.terminal);
 const dielectricHeat=abs2(terminalV)*winding.dielectric.relaxation.re;
 const heat=abs2(iw)*winding.rw+abs2(loopCurrent)*K.loopROhm+dielectricHeat;
 return {a,b,c,d:z(),e:sub(c,scale(is,K.rsScale*m.rsOhm+K.rsOffsetOhm)),
  zx,zs,z2,z3,C,ix,is,yd,yx,ys,source,difference:sub(b,c),heat,dielectricHeat,winding};
}

export function inputEnergy(m,floorMV) {
 let signal;
 if(m.input===1)signal=0;
 else if(m.input===2) {
  const w=2*Math.PI*frequency(m.frequencyHz);
  const loading=divide(z(1),add(z(1),scale(z(1/K.detectorOhm,w*K.detectorPF*1e-12),K.calROhm)));
  signal=m.power?K.calMV*Math.sqrt(abs2(loading)):0;
 } else signal=1000*Math.sqrt(abs2(coupledPhasors(m).difference));
 return signal*signal+floorMV*floorMV;
}

export function visibleRMS(energy,range,t,phase) {
 // Finite-band converter noise uses physical time, not action count. Its size
 // is observable on ZERO/CAL and decreases on narrower ranges.
 const noise=(.0003+.000002*range)*
  (.6*Math.sin(2*Math.PI*.73*t+phase)+.4*Math.sin(2*Math.PI*1.19*t+2*phase));
 const raw=K.detectorGain*Math.sqrt(Math.max(0,energy))+K.detectorZeroMV+noise;
 const quantum=range/10000;
 return {overload:raw>range,rmsMV:Number((Math.round(clamp(raw,0,range)/quantum)*quantum).toFixed(4))};
}

export function terminalFromNull(m) {
 const {w,zs}=standards(m);
 const {z2,z3}=ratioArms(w);
 const measured=divide(mul(z2,z3),zs);
 return {w,z:sub(measured,z(K.leadROhm,w*K.leadLmH*.001))};
}

export function recoverWinding(first,second) {
 const data=[first,second].map(m=>{
  const {w,z:terminal}=terminalFromNull(m),y=divide(z(1),terminal);
  const temperature=m.temperatureC-K.probeOffsetC,dT=temperature-20;
  const A=1+K.resistanceTC*dT,B=1+K.inductanceTC*dT;
  const D=1+K.capacitanceTC*dT;
  return {w,y,A,B,D,h:B*y.re/(A*D),u:y.im/(w*D)};
 });
 // u = Cp20 - (L20/R20) h eliminates self capacitance without subtracting
 // the nearly equal high-Q terms in a real-admittance intercept.
 const [a,b]=data,ratio=(b.u-a.u)/(a.h-b.h);
 const resistances=data.map(d=>d.A/
  (d.y.re*(d.A*d.A+(d.w*ratio*d.B)**2)));
 const R=(resistances[0]+resistances[1])/2,L=ratio*R;
 if(!(R>0&&L>0))throw Error('Measured admittances do not identify a passive winding');
 const cp=data.map(d=>d.u+ratio*d.h);
 return {L:1000*L,R,cpNF:1e9*(cp[0]+cp[1])/2};
}

// This reduction consumes only native standard windows and probe/ruler readings.
// For each trial Ca, two admittances eliminate Cp; a third independent real
// admittance identifies Ca. Every operation is real calculator arithmetic.
export function recoverDielectric(observations) {
 if(observations.length<3)throw Error('Three independent nulls are required');
 const data=observations.map(m=>{
  const {w,z:terminal}=terminalFromNull(m);
  const T=m.temperatureC-K.probeOffsetC,dT=T-20;
  const A=1+K.resistanceTC*dT,B=1+K.inductanceTC*dT,D=1+K.capacitanceTC*dT;
  const J=dielectricAdmittance(w,T,0,1).y;
  return {w,y:divide(z(1),terminal),A,B,D,J};
 });
 const infer=caNF=>{
  const reduced=data.map(d=>{
   const y=sub(d.y,scale(d.J,caNF));
   return {...d,y,h:d.B*y.re/(d.A*d.D),u:y.im/(d.w*d.D)};
  });
  const a=reduced[0],b=reduced.at(-1),ratio=(b.u-a.u)/(a.h-b.h);
  const R=a.A/(a.y.re*(a.A*a.A+(a.w*ratio*a.B)**2)),L=ratio*R;
  const cp=a.u+ratio*a.h;
  if(!(R>0&&L>0&&cp>=0))return null;
  const residuals=reduced.map(d=>sub(d.y,add(
   divide(z(1),z(R*d.A,d.w*L*d.B)),z(0,d.w*cp*d.D))));
  return {R,L,cp,caNF,residual:residuals[1].re,
   error:residuals.reduce((sum,r)=>sum+abs2(r),0)};
 };
 const roots=[];
 let previous=null;
 for(let ca=0;ca<=200;ca+=.25) {
  const current=infer(ca);
  if(current&&previous&&current.residual*previous.residual<=0) {
   let lo=previous.caNF,hi=ca,left=previous;
   for(let i=0;i<45;i++){
    const mid=infer((lo+hi)/2);
    if(!mid)break;
    if(mid.residual*left.residual<=0)hi=mid.caNF;else {lo=mid.caNF;left=mid;}
   }
   const root=infer((lo+hi)/2);if(root)roots.push(root);
  }
  previous=current;
 }
 if(!roots.length)throw Error('Public nulls do not identify a passive dielectric winding');
 const best=roots.sort((a,b)=>a.error-b.error)[0];
 return {L:1000*best.L,R:best.R,cpNF:1e9*best.cp,caNF:best.caNF};
}
