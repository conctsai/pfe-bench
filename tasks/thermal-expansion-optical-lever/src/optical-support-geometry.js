// Actual seat/post motion and ray intersection for the dynamic array branch.
import {OPT,opticalLayout} from './optical-geometry.js';
import {arrayStrainIntegral} from './optical-array-physics.js';
import {memberExtension,plateRise} from './optical-support-thermal.js';
import {supportStrain,SUPPORT_CURVE} from './support-material.js';
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]);
const mul=(a,s)=>a.map(x=>x*s),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>mul(a,1/Math.hypot(...a));
function quaternionFromBasis(u,v,w) {
 // Matrix columns u,v,w; the physical rotations here are close to identity.
 const trace=u[0]+v[1]+w[2],s=Math.sqrt(1+trace)*2;
 return [(v[2]-w[1])/s,(w[0]-u[2])/s,(u[1]-v[0])/s,s/4];
}
function mirrorBasis(theta,beta) {
 const c=Math.cos(theta),s=Math.sin(theta),cb=Math.cos(beta),sb=Math.sin(beta);
 return {u:[c,s*sb,-s*cb],v:[0,cb,sb],w:[s,-c*sb,c*cb]};
}
export function intersectTranslatedMirror({source,screenX,scaleZeroZ,mirrorCentre,normal,axisY,axisZ}) {
 const incident=[-1,0,0],den=dot(incident,normal);
 if(Math.abs(den)<1e-12)throw Error('Laser parallel to mirror');
 const t=dot(sub(mirrorCentre,source),normal)/den;
 if(t<0)throw Error('Mirror behind laser');
 const hit=add(source,mul(incident,t)),direction=sub(incident,mul(normal,2*den));
 if(direction[0]<=0)throw Error('Reflection misses screen');
 const q=(screenX-hit[0])/direction[0],spot=add(hit,mul(direction,q));
 const local=sub(hit,mirrorCentre);
 if(axisY && (Math.abs(dot(local,axisY))>16 || Math.abs(dot(local,axisZ))>14))throw Error('Laser misses finite mirror');
 return {source:[...source],incident,hit,normal:[...normal],direction,spot,scaleMm:scaleZeroZ-spot[2]};
}
export function tiltedLeverContact({rodEnd,rodAxis,pivot,baselineMm,beta,minLiftMm=-1,maxLiftMm=2,capRadiusMm=8}) {
 const ez=[0,-Math.sin(beta),Math.cos(beta)],ex=[1,0,0];
 const A=baselineMm*dot(ez,rodAxis),B=-baselineMm*dot(ex,rodAxis),C=dot(sub(pivot,rodEnd),rodAxis);
 const radius=Math.hypot(A,B),argument=-C/radius;
 if(Math.abs(argument)>1)throw Error('Lever cannot reach cap plane');
 const demand=Math.asin(argument)-Math.atan2(B,A),minimum=Math.asin(minLiftMm/baselineMm),maximum=Math.asin(maxLiftMm/baselineMm);
 if(demand>maximum+1e-10)throw Error('Lever travel exhausted: solid interference');
 const contact=demand>=minimum,thetaRad=contact?demand:minimum,liftMm=baselineMm*Math.sin(thetaRad);
 const foot=add(pivot,add(mul(ex,-baselineMm*Math.cos(thetaRad)),mul(ez,liftMm)));
 const relative=sub(foot,rodEnd),signedGap=dot(relative,rodAxis),lateral=Math.hypot(...sub(relative,mul(rodAxis,signedGap)));
 if(lateral>capRadiusMm)throw Error('Third foot missed tilted rod cap');
 return {thetaRad,rollRad:beta,footX:-baselineMm*Math.cos(thetaRad),footZ:foot[2],worldFoot:foot,
  liftMm,contact,gapMm:signedGap,remainingTravelMm:maxLiftMm-liftMm,forceN:contact ? .06 : 0,
  capLateralClearanceMm:capRadiusMm-lateral};
}
// Exact strain integral of the linearly interpolated finite-volume T field.
export function squaredExcessIntegral(m,y,referenceC,end=m.L0mm){
 let sum=0;
 for(let i=1;i<m.nodes.length;i++){
  const a=m.nodes[i-1],b=Math.min(end,m.nodes[i]);if(b<=a)continue;
  const u=y.rod[i-1]-referenceC,v=u+(y.rod[i]-y.rod[i-1])*(b-a)/(m.nodes[i]-a);
  sum+=(b-a)*(u*u+u*v+v*v)/3;
 }return sum;
}
export function supportedOpticalGeometry(m,y,alphaMicroPerK,b,D) {
 const p=opticalLayout(m.L0mm,b,D),pins=m.pins.map(c=>{
  const bottom=[c.a[0],c.a[1],28+plateRise(m,y,c.a[0],c.a[1])],length=c.length+memberExtension(m,y,c);
  return {bottom,top:add(bottom,[0,0,length]),length,centre:add(bottom,[0,0,length/2])};
 });
 let axis=unit(cross(sub(pins[1].top,pins[0].top),sub(pins[2].top,pins[0].top)));
 if(axis[2]<0)axis=mul(axis,-1);
 const ringStrain=m.seatRing.nodes.reduce((s,id,i)=>s+m.seatRing.areas[i]*supportStrain(y.T[id],m.ambientC),0)
  /m.seatRing.areas.reduce((a,b)=>a+b,0),thickness=2*(1+ringStrain);
 const ringBottom=[0,1,2].map(k=>pins.reduce((s,c)=>s+c.top[k],0)/3);
 const anchor=add(ringBottom,mul(axis,thickness));
 const rodU=unit([1,0,-axis[0]/axis[2]]),rodV=cross(axis,rodU),rodQuaternion=quaternionFromBasis(rodU,rodV,axis);
 const strain=(end=m.L0mm)=>1e-6*(alphaMicroPerK*arrayStrainIntegral(m,y,m.ambientC,end)+(m.personalCurvature??0)*squaredExcessIntegral(m,y,m.ambientC,end));
 const length=m.L0mm+strain(),end=add(anchor,mul(axis,length));
 const supports=m.posts.map(side=>{
  const bottom=[-430,side.mount.a[1],28+plateRise(m,y,-430,side.mount.a[1])];
  const mountLength=side.mount.length+memberExtension(m,y,side.mount),postLength=side.post.length+memberExtension(m,y,side.post),bearingLength=side.bearing.length+memberExtension(m,y,side.bearing);
  return {mount:{centre:add(bottom,[0,0,mountLength/2]),length:mountLength},
   post:{centre:add(bottom,[0,0,mountLength+postLength/2]),length:postLength},
   bearing:{centre:add(bottom,[0,0,mountLength+postLength+bearingLength/2]),length:bearingLength},
   top:add(bottom,[0,0,mountLength+postLength+bearingLength])};
 });
 const beta=Math.asin((supports[1].top[2]-supports[0].top[2])/90),pivot=[-430,100,(supports[0].top[2]+supports[1].top[2])/2];
 const contact=tiltedLeverContact({rodEnd:end,rodAxis:axis,pivot,baselineMm:b,beta});
 const basis=mirrorBasis(contact.thetaRad,beta),mirrorQuaternion=quaternionFromBasis(basis.u,basis.v,basis.w);
 const rearFeet=[-1,1].map(sign=>add(pivot,mul(basis.v,sign*45)));
 // Carriage laser and ruler share their original remote datum. The beam is
 // NOT re-aimed at the translating mirror centre; solve its plane hit.
 const source=[p.screenX,100,p.pivotZ];
 const ray=intersectTranslatedMirror({source,screenX:p.screenX,scaleZeroZ:p.pivotZ,
  mirrorCentre:pivot,normal:basis.u,axisY:basis.v,axisZ:basis.w});
 const sensors=m.sensorPositionsMm.map((x,i)=>{
  const longitudinal=x+strain(x);
  const point=add(add(anchor,mul(axis,longitudinal)),mul(rodV,-(i===0?9:i===6?3.5:5)));
  return {channel:i,point,normal:i===6?axis:mul(rodV,-1)};
 });
 const gx=[m.platen.ex[0],...m.platen.xc,m.platen.ex.at(-1)],gy=[m.platen.ey[0],...m.platen.yc,m.platen.ey.at(-1)];
 const heights=gy.flatMap(z=>gx.map(x=>28+plateRise(m,y,x,z)));
 return {geometry:{
  rod:{radius:5,length,centre:add(anchor,mul(axis,length/2)),axis,quaternion:rodQuaternion},
  cap:{radius:8,thickness:2,centre:sub(end,axis),normal:axis,quaternion:rodQuaternion},
  anchor,end,seatPins:pins,seatRing:{centre:add(ringBottom,mul(axis,thickness/2)),thickness,quaternion:rodQuaternion},
  collar:{centre:anchor,quaternion:rodQuaternion},rearSupports:supports,rearFeet,thirdFoot:contact.worldFoot,
  mirror:{centre:pivot,angleRad:contact.thetaRad,rollRad:beta,quaternion:mirrorQuaternion,width:32,height:28},
  screen:{centre:source,distanceMm:D,zeroZ:p.pivotZ},sensorContacts:sensors,
  platen:{xEdges:gx,yEdges:gy,heights},ray,
 },contact,ray,
 diagnostics:{anchorShiftMm:sub(anchor,[p.rodX,100,50]),postTopShiftMm:supports.map(s=>s.top[2]-p.pivotZ),
  mirrorShiftMm:sub(pivot,p.pivot),mirrorRollRad:beta,rodAxis:axis,
  // Explicit residuals, NOT clipped measured displacements or grade guards.
  internalRigidLeverBoundMm:90*(Math.max(...SUPPORT_CURVE.map(x=>x[1]))-Math.min(...SUPPORT_CURVE.map(x=>x[1])))*1e-6,
  ringWarpBoundMm:2*(Math.max(...m.seatRing.nodes.map(i=>supportStrain(y.T[i],m.ambientC)))-Math.min(...m.seatRing.nodes.map(i=>supportStrain(y.T[i],m.ambientC)))),
 }};
}
