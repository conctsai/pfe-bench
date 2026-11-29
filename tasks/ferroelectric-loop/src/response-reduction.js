// Pure arithmetic on observed native output samples. No world, material,
// target, manufactured component or private acquisition access is possible.
export function undoCascade(v,h,poleMS) {
 if(v.length!==5||v.some(x=>!Number.isFinite(x))||!(h>0)||poleMS.length!==2)
  throw Error('Five finite samples and a measured two-pole response are required');
 const a=poleMS[0]*.001,b=poleMS[1]*.001;
 const d1=(v[0]-8*v[1]+8*v[3]-v[4])/(12*h);
 const d2=(-v[0]+16*v[1]-30*v[2]+16*v[3]-v[4])/(12*h*h);
 return v[2]+(a+b)*d1+a*b*d2;
}
export function expandOutput(value,kneeV,slopeV) {
 return kneeV*Math.sinh(value/slopeV);
}
export function reconstructPoint(samples,frequencyHz,spacing,calibration) {
 const h=spacing/(512*frequencyHz);
 if(calibration.cross)samples=samples.map(p=>unmixOutput(p,calibration.cross));
 const channel=(axis,poles,knee)=>{
  const v=samples.map(p=>calibration.logSlopeV===undefined?p[axis]:
   expandOutput(p[axis],knee,calibration.logSlopeV));
  return undoCascade(v,h,poles);
 };
 return {X:channel('X',calibration.xTauMS,calibration.xKneeV),
  Y:channel('Y',calibration.yTauMS,calibration.yKneeV)};
}
// Four independent residual observations: r0 is the known step magnitude;
// r1,r2,r3 are obtained from three equally spaced native transient samples.
// Pole order is not identifiable or needed: only their sum/product matters.
export function identifyChannel(plateau,transient,h,level,slope) {
 const knee=level/Math.sinh(plateau/slope);
 const [r0,r1,r2,r3]=[level,...transient.map(v=>level-expandOutput(v,knee,slope))];
 const d=r1*r1-r0*r2;
 const s=(r1*r2-r0*r3)/d,p=(s*r1-r2)/r0,discriminant=s*s-4*p;
 if(!(knee>0&&d>0&&discriminant>=0))throw Error('Unresolved calibration transient');
 const roots=[(s-Math.sqrt(discriminant))/2,(s+Math.sqrt(discriminant))/2];
 if(roots.some(x=>!(x>0&&x<1)))throw Error('Calibration poles are not stable');
 return {kneeV:knee,tauMS:roots.map(x=>-1000*h/Math.log(x)),residuals:[r0,r1,r2,r3]};
}
export function identifyResponse(observations,frequencyHz,specification) {
 const at=i=>{
  const p=observations.find(p=>p.index===i);
  if(!p||!Number.isFinite(p.X)||!Number.isFinite(p.Y))throw Error('Missing observed CAL point '+i);
  return p;
 };
 const {calibrationV:level,logSlopeV:slope}=specification;
 const x=identifyChannel(at(224).X,[4,8,12].map(i=>at(i).X),4/(512*frequencyHz),level,slope);
 const y=identifyChannel(at(224).Y,[10,20,30].map(i=>at(i).Y),10/(512*frequencyHz),level,slope);
 return {xTauMS:x.tauMS,yTauMS:y.tauMS,xKneeV:x.kneeV,yKneeV:y.kneeV,logSlopeV:slope};
}

export function unmixOutput(p,cross) {
 const [xy,yx]=cross,det=1-xy*yx;
 if(!(Math.abs(det)>.1))throw Error('Unresolved channel network');
 return {...p,X:(p.X-xy*p.Y)/det,Y:(p.Y-yx*p.X)/det};
}
export function identifyIsolated(xs,ys,frequencyHz,specification) {
 const px=xs.find(p=>p.index===224),py=ys.find(p=>p.index===224);
 const cross=[py.X/py.Y,px.Y/px.X];
 const x=identifyChannel(px.X,[4,8,12].map(i=>xs.find(p=>p.index===i).X),4/(512*frequencyHz),specification.calibrationV,specification.logSlopeV);
 const y=identifyChannel(py.Y,[10,20,30].map(i=>ys.find(p=>p.index===i).Y),10/(512*frequencyHz),specification.calibrationV,specification.logSlopeV);
 return {cross,xTauMS:x.tauMS,yTauMS:y.tauMS,xKneeV:x.kneeV,yKneeV:y.kneeV,logSlopeV:specification.logSlopeV};
}
