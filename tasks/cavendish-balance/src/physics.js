import {G,layout,sourceRadius,inertia,carrierLimits} from './geometry.js';
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const rad=d=>d*Math.PI/180;
export const quantize=(x,q)=>Math.round(x/q)*q;

// Both test spheres feel BOTH source spheres. All four distances are finite.
// Outside nonoverlapping homogeneous spheres Newton's shell theorem is exact.
export function torquePerKg(theta,carrierDeg,variant) {
 const p=layout(variant),a=p.a/1000,R=sourceRadius(variant)/1000;
 const c=Math.cos(theta),s=Math.sin(theta),phi=rad(carrierDeg);
 let torque=0;
 for(const i of [-1,1]) {
  const x=i*a*c,y=i*a*s;
  for(const j of [-1,1]) {
   const dx=j*R*Math.cos(phi)-x,dy=j*R*Math.sin(phi)-y;
   const d=Math.hypot(dx,dy),f=G.gravitation*p.probeMass/(d*d*d);
   torque+=x*f*dy-y*f*dx;
  }
 }
 return torque;
}
export function neutralGradient(variant) {
 const p=layout(variant),a=p.a/1000,R=sourceRadius(variant)/1000;
 return 12*G.gravitation*p.probeMass*a*a*R*R/(a*a+R*R)**2.5;
}
export const opticalMM=(theta,variant)=>layout(variant).opticalLength*Math.tan(2*theta);
export const opticalAngle=(mm,variant)=>Math.atan(mm/layout(variant).opticalLength)/2;
export function acceleration(theta,omega,carrierDeg,device,variant,time=0) {
 return (device.mass*torquePerKg(theta,carrierDeg,variant)-device.kappa*theta+(device.biasTorque??0)+(device.driftTorque??0)*time)/inertia(variant)-2*device.beta*omega;
}
export function equilibrium(carrierDeg,device,variant) {
 let lo=-G.thetaLimit,hi=G.thetaLimit;
 for(let i=0;i<70;i++) {
  const mid=(lo+hi)/2;
  if(acceleration(mid,0,carrierDeg,device,variant)>0)lo=mid;else hi=mid;
 }
 return (lo+hi)/2;
}

export function mechanicalPose(theta,carrierDeg,variant) {
 const p=layout(variant),R=sourceRadius(variant),phi=rad(carrierDeg);
 return {
  probes:[-1,1].map(i=>[i*p.a*Math.cos(theta),i*p.a*Math.sin(theta),0]),
  sources:[-1,1].map(i=>[i*R*Math.cos(phi),i*R*Math.sin(phi),0]),
  pins:[-1,1].flatMap(i=>[-1,1].map(j=>[
   i*p.a*Math.cos(G.thetaLimit),j*(p.probeRadius+p.a*Math.sin(G.thetaLimit)+1.5),0
  ]))
 };
}
function distanceToBox([x,y,z],[hx,hy,hz]) {
 return Math.hypot(Math.max(0,Math.abs(x)-hx),Math.max(0,Math.abs(y)-hy),Math.max(0,Math.abs(z)-hz));
}
// Signed clearances of actual moving rigid envelopes. Units: mm.
// Rigid attachments (probe/rod, sphere/seat, knob/shaft) are intentional joints.
export function mechanicalClearances(theta,carrierDeg,variant) {
 const p=layout(variant),pose=mechanicalPose(theta,carrierDeg,variant),out=[];
 const put=(pair,gap)=>out.push({pair,gap});
 for(const [i,v] of pose.probes.entries()) {
  put('probe '+i+' / inner glass X',p.cellHalfX-p.probeRadius-Math.abs(v[0]));
  put('probe '+i+' / inner glass Y',p.cellHalfY-p.probeRadius-Math.abs(v[1]));
  put('probe '+i+' / inner glass Z',p.cellHalfZ-p.probeRadius);
  for(const [j,q] of pose.pins.entries())
   put('probe '+i+' / stop pin '+j,Math.hypot(v[0]-q[0],v[1]-q[1])-p.probeRadius-1.5);
  for(const [j,q] of pose.sources.entries())
   put('probe '+i+' / source '+j,Math.hypot(v[0]-q[0],v[1]-q[1])-p.probeRadius-p.sourceRadius);
 }
 for(const [j,q] of pose.sources.entries()) {
  put('source '+j+' / outer cell',distanceToBox(q,[p.cellHalfX+p.wall,p.cellHalfY+p.wall,p.cellHalfZ+p.wall])-p.sourceRadius);
  // Pedestals end at the lower tangent of their sphere, below the cell floor.
  put('source post '+j+' / cell bottom',(p.pivot[2]-p.cellHalfZ-p.wall)-(p.pivot[2]-p.sourceRadius));
  put('source '+j+' / carrier',p.pivot[2]-p.sourceRadius-p.rotorBottom-p.rotorThickness);
  const framePosts=variant==='bench'?[[-126,0,7],[126,0,7]]:[[0,111,12]];
  for(const [x,y,r] of framePosts)
   put('source '+j+' / suspension frame',Math.hypot(q[0]-x,q[1]-y)-p.sourceRadius-r);
  for(const [k,v] of pose.pins.entries())
   put('source '+j+' / stop pin '+k,Math.hypot(q[0]-v[0],q[1]-v[1])-p.sourceRadius-1.5);
 }
 put('source / source',2*sourceRadius(variant)-2*p.sourceRadius);
 put('carrier bore / fixed pier',p.rotorInner-p.pierRadius);
 put('carrier underside / deck',p.rotorBottom-p.deckZ);
 // Knob is a 38 mm diameter cylinder, bottom 2 mm above its mounting collar.
 put('handwheel / collar',G.knob.bottomClearance);
 const orbit=sourceRadius(variant)+G.sourceStop.orbitOffset;
 const radii=G.sourceStop.movingRadius+G.sourceStop.fixedRadius;
 const pad=2*Math.asin(radii/(2*orbit)),[low,high]=carrierLimits(variant);
 for(const stop of [rad(low)-pad,rad(high)+pad]) {
  const moving=rad(carrierDeg);
  put('carrier lug / sector stop',Math.hypot(orbit*(Math.cos(moving)-Math.cos(stop)),orbit*(Math.sin(moving)-Math.sin(stop)))-radii);
  const x=orbit*Math.cos(stop-moving)-(sourceRadius(variant)+12),y=orbit*Math.sin(stop-moving);
  put('carrier tab / sector stop',Math.hypot(Math.max(0,Math.abs(x)-4),Math.max(0,Math.abs(y)-2))-G.sourceStop.fixedRadius);
 }
 put('carrier rim / stop posts',orbit-G.sourceStop.fixedRadius-(sourceRadius(variant)+12));
 put('rod / inner glass X',p.cellHalfX-p.a*Math.abs(Math.cos(theta))-p.rodRadius*Math.abs(Math.sin(theta)));
 put('rod / inner glass Y',p.cellHalfY-p.a*Math.abs(Math.sin(theta))-p.rodRadius*Math.abs(Math.cos(theta)));
 put('mirror / inner glass Y',p.cellHalfY-4*Math.abs(Math.cos(theta))-Math.abs(Math.sin(theta)));
 put('mirror / inner glass roof',p.cellHalfZ-16);
 return out;
}
export function penetrationAt(theta,carrierDeg,variant) {
 return Math.max(0,...mechanicalClearances(theta,carrierDeg,variant).map(x=>-x.gap));
}

// RK4 integrates the damped torsion equation; the recorder detects actual
// velocity sign changes. It never obtains a period from the specimen's kappa.
export function createDynamics({variant,mass,kappa,beta,theta=0,omega=0,carrierDeg=90,biasTorque=0,driftTorque=0}) {
 const device={mass,kappa,beta,biasTorque,driftTorque};
 const [lo,hi]=carrierLimits(variant);
 let angle=clamp(theta,-G.thetaLimit,G.thetaLimit),speed=omega,phi=clamp(carrierDeg,lo,hi),time=0;
 let origin=0,nextTrace=0,peaks=[],trace=[];
 let maximum=0,samples=0,contacts=0,currentPenetration=0;
 function auditPose() {
  currentPenetration=penetrationAt(angle,phi,variant);
  maximum=Math.max(maximum,currentPenetration);samples++;
 }
 function recordTrace() {
  if(time-origin+1e-9<nextTrace)return;
  trace.push({t_s:quantize(time-origin,G.timeQuantum),s_mm:quantize(opticalMM(angle,variant),G.positionQuantum)});
  if(trace.length>360)trace.shift();
  nextTrace=time-origin+2;
 }
 function step(dt,phiEnd=phi) {
  const oldA=angle,oldW=speed,oldPhi=phi,oldTime=time;
  const acc=(a,w,f,t)=>acceleration(a,w,f,device,variant,t);
  const k1a=speed,k1w=acc(angle,speed,oldPhi,oldTime);
  const k2a=speed+dt*k1w/2,k2w=acc(angle+dt*k1a/2,k2a,(oldPhi+phiEnd)/2,oldTime+dt/2);
  const k3a=speed+dt*k2w/2,k3w=acc(angle+dt*k2a/2,k3a,(oldPhi+phiEnd)/2,oldTime+dt/2);
  const k4a=speed+dt*k3w,k4w=acc(angle+dt*k3a,k4a,phiEnd,oldTime+dt);
  angle+=dt*(k1a+2*k2a+2*k3a+k4a)/6;
  speed+=dt*(k1w+2*k2w+2*k3w+k4w)/6;
  phi=phiEnd;time+=dt;
  if(Math.abs(angle)>G.thetaLimit) {
   const sign=Math.sign(angle);angle=sign*G.thetaLimit;
   if(speed*sign>0)speed*=-.05; // weak rebound against the actual stop pins
   contacts++;
  } else if(oldW>0&&speed<=0&&peaks.length<3) {
   const f=oldW/(oldW-speed),at=oldA+f*(angle-oldA);
   const amplitude=quantize(opticalMM(at,variant),G.positionQuantum);
   if(amplitude>0)peaks.push({t_s:quantize(oldTime+f*dt-origin,G.timeQuantum),s_mm:amplitude});
  }
  auditPose();recordTrace();
 }
 function advance(seconds) {
  const n=Math.ceil(seconds/G.step);
  for(let i=0;i<n;i++)step(seconds/n);
 }
 function moveCarrier(next) {
  next=clamp(next,lo,hi);
  const start=phi,duration=Math.abs(next-start)/G.carrierSpeed,n=Math.ceil(duration/G.step);
  for(let i=0;i<n;i++)step(duration/n,start+(next-start)*(i+1)/n);
  auditPose();
 }
 function clearRecorder() {
  origin=time;nextTrace=0;peaks=[];trace=[];recordTrace();
 }
 function kick() { speed+=G.kickVelocity; }
 function measure() {
  const s=opticalMM(angle,variant);
  return {time_s:quantize(time-origin,G.timeQuantum),s_mm:quantize(s,G.positionQuantum),
   carrier_deg:quantize(phi,G.angleQuantum),overload:Math.abs(s)>30,
   peaks:peaks.map(x=>({...x})),trace:trace.map(x=>({...x})),
   recorder:peaks.length===3?'HOLD 3/3':'ARMED '+peaks.length+'/3',calibration:calibration(variant)};
 }
 auditPose();recordTrace();
 return {advance,moveCarrier,kick,clearRecorder,measure,
  pose:()=>({theta:angle,omega:speed,carrierDeg:phi}),
  // Private runtime diagnostic, forwarded to renderer.audit(), NOT a reading.
  physicsReport:()=>({max_recorded_penetration:maximum,unit:'mm',
   current_max_penetration:currentPenetration,sampled_poses:samples,contact_events:contacts,
   scope:'mm; runtime source-sphere/post/frame sweeps, carrier/pier/deck/sector stops and tab, probes/rod/glass/stop pins, mirror and handwheel envelopes. Rigid attachments and bearing contacts excluded.'})
 };
}

// Values on the engraved calibration plate, not specimen/target parameters.
export function calibration(variant) {
 const p=layout(variant);
 return {a_mm:p.a,b_mm:p.b,m_kg:p.probeMass,
  I_kg_m2:Number(inertia(variant).toPrecision(6)),L_mm:p.opticalLength,
  G:G.gravitation,position_resolution_mm:G.positionQuantum,time_resolution_s:G.timeQuantum};
}
