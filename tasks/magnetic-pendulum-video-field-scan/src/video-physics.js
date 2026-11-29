import {G} from './geometry.js';
import {V,imagePoint,markerPosition} from './video-geometry.js';
import {clamp,quantize} from './physics.js';

// Series electrically, parallel magnetically: each wound return limb carries
// half of the gap flux. N I = Phi R_gap + (Phi/2) R_iron. Do NOT add the two
// coils' turns across a single gap. The iron section is the smaller actual core/bar.
export function gapFieldMT(currentA){
 const c=V.coil,m=V.magnet,gapArea=G.poleWidthMm*G.poleHeightMm*1e-6;
 const ironArea=Math.min(Math.PI*m.coreRadiusMm**2,m.returnDepthMm*m.returnHeightMm)*1e-6;
 const equivalentIronGap=c.coreLengthM*gapArea/(2*c.relativeMu*ironArea);
 return 1000*c.mu0*c.turnsPerLimb*currentA/(G.gapMm/1000+equivalentIronGap);
}
export function currentAfter(current,target,seconds){
 const x=target+(current-target)*Math.exp(-seconds/V.coil.tauS);
 return Math.abs(gapFieldMT(x-target))<.01?target:x;
}
// Finite pole-face fringe profile used by the translating transverse Hall probe.
export function hallFieldMT(fieldMT,strokeMm){
 const z=V.hall.parkZ-strokeMm,mid=V.plateCenter[2]-14,half=G.poleHeightMm/2,edge=G.gapMm/2;
 const shape=(Math.tanh((z-mid+half)/edge)-Math.tanh((z-mid-half)/edge))/(2*Math.tanh(half/edge));
 return fieldMT*shape;
}
export function hallVoltage(fieldMT,strokeMm){
 return quantize(V.hall.zeroV+V.hall.sensitivityVPerMT*hallFieldMT(fieldMT,strokeMm),V.hall.quantumV);
}

// Low-frequency loop: emf = -B (dPhi/B dtheta) omega; torque = B h i.
// Horizontal sweep gives cos(theta), with finite overlap if a plate leaves a shoe.
// No continuation of a fitted exponential below 4 degrees or above 12 degrees.
export function fluxDerivative(plate,theta){
 const cx=G.lengthM*1000*Math.sin(theta),cz=V.pivot[2]-G.lengthM*1000*Math.cos(theta);
 const halfX=(G.plate.width*Math.abs(Math.cos(theta))+G.plate.height*Math.abs(Math.sin(theta)))/2;
 const halfZ=(G.plate.height*Math.abs(Math.cos(theta))+G.plate.width*Math.abs(Math.sin(theta)))/2;
 const xOverlap=clamp((G.poleWidthMm/2+halfX-Math.abs(cx))/(2*halfX),0,1);
 const poleZ=V.plateCenter[2]-14,lo=poleZ-G.poleHeightMm/2,hi=poleZ+G.poleHeightMm/2;
 const zOverlap=clamp((Math.min(cz+halfZ,hi)-Math.max(cz-halfZ,lo))/G.poleHeightMm,0,1);
 return plate.fluxSlopeM2*Math.cos(theta)*xOverlap*zOverlap;
}
export function torques(device,plate,fieldMT,theta,omega){
 const p=device[plate],I=G.inertiaKgM2,h=fluxDerivative(p,theta),B=fieldMT/1000;
 const emf=-B*h*omega,current=emf/p.resistanceOhm;
 const gravity=-I*G.gravity/G.lengthM*Math.sin(theta);
 const air=-2*I*p.airGamma*omega;
 // A regularized boundary-friction bearing, negligible in the specified window
 // but not a viscous/exponential tail as the swing approaches rest.
 const bearing=-V.solver.bearingTorqueNm*Math.tanh(omega/V.solver.bearingVelocityRadS);
 const magnetic=B*h*current;
 return {gravity,air,bearing,magnetic,emf,current,
  heat:-(air+bearing+magnetic)*omega,
  acceleration:(gravity+air+bearing+magnetic)/I};
}
export function energy(theta,omega){
 return G.inertiaKgM2*(omega*omega/2+G.gravity/G.lengthM*(1-Math.cos(theta)));
}
export function stepMotion(y,dt,device,plate,fieldMT){
 const f=a=>{const q=torques(device,plate,fieldMT,a.theta,a.omega);return [a.omega,q.acceleration,q.heat];};
 const shifted=(a,k,s)=>({theta:a.theta+s*k[0],omega:a.omega+s*k[1],heat:a.heat+s*k[2]});
 const a=f(y),b=f(shifted(y,a,dt/2)),c=f(shifted(y,b,dt/2)),d=f(shifted(y,c,dt));
 return {theta:y.theta+dt*(a[0]+2*b[0]+2*c[0]+d[0])/6,
  omega:y.omega+dt*(a[1]+2*b[1]+2*c[1]+d[1])/6,
  heat:y.heat+dt*(a[2]+2*b[2]+2*c[2]+d[2])/6};
}
export function framePosition(theta){
 const {u,v}=imagePoint(markerPosition(theta));
 return {u:quantize(u,V.camera.pixelQuantum),v:quantize(v,V.camera.pixelQuantum)};
}
