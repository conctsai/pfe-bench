// Massive rods and disk bobs; q is positive toward +X.
export const rad = degrees => degrees*Math.PI/180;
export const deg = radians => radians*180/Math.PI;
export const clamp = (x,lo,hi) => Math.max(lo,Math.min(hi,x));
export const quantize = (x,step) => Number((Math.round(x/step)*step).toFixed(10));

export function springGeometry(q1,q2,p) {
 const a=p.arm,b=p.armB??a;
 const dx=p.separation+b*Math.sin(q2)-a*Math.sin(q1);
 const dz=a*Math.cos(q1)-b*Math.cos(q2);
 const dy=p.depth??0;
 const rest=p.restLength??Math.hypot(p.separation,a-b,dy);
 const length=Math.hypot(dx,dz,dy);
 return {dx,dy,dz,length,extension:length-rest};
}
// A massless series flexure enforces axial force continuity with the specimen.
// z is the dashpot's relaxed extension in the parallel Maxwell branch.
export function axialAssembly(extension,z,p) {
 if(!p.mountStiffness)return {x:extension,u:0,force:p.stiffness*extension+(p.cubic??0)*extension**3};
 if(!p.connected)return {x:0,u:0,force:0};
 const km=p.mountStiffness,kr=p.relaxationStiffness??0,c=p.cubic??0;
 const linear=km+p.stiffness+kr;
 let x=(km*extension+kr*z)/linear;
 for(let n=0;n<5;n++)x-=(linear*x+c*x**3-km*extension-kr*z)/(linear+3*c*x*x);
 let u=extension-x;
 const contact=Math.abs(u)>(p.mountTravel??Infinity);
 if(contact){u=clamp(u,-p.mountTravel,p.mountTravel);x=extension-u;}
 return {x,u,force:contact?p.stiffness*x+c*x**3+kr*(x-z):km*u,contact};
}
export function derivative(y,p) {
 const [q1,q2,v1,v2,z=0]=y, s=springGeometry(q1,q2,p);
 const a=axialAssembly(s.extension,z,p),f=s.length>0?a.force/s.length:0;
 const t1=f*p.arm*(s.dx*Math.cos(q1)+s.dz*Math.sin(q1));
 const t2=-f*(p.armB??p.arm)*(s.dx*Math.cos(q2)+s.dz*Math.sin(q2));
 const gravity=p.massMoment*p.gravity;
 const out=[p.brakeA?0:v1,p.brakeB?0:v2,p.brakeA?0:(-gravity*Math.sin(q1)+t1)/p.inertia-2*p.damping*v1,
  p.brakeB?0:(-(p.massMomentB??p.massMoment)*p.gravity*Math.sin(q2)+t2)/(p.inertiaB??p.inertia)-2*(p.dampingB??p.damping)*v2];
 if(y.length>4)out.push(p.connected?(a.x-z)/p.relaxationTime:-z/p.relaxationTime);
 return out;
}
export function rk4(y,dt,p) {
 const a=derivative(y,p);
 const b=derivative(y.map((x,i)=>x+dt*a[i]/2),p);
 const c=derivative(y.map((x,i)=>x+dt*b[i]/2),p);
 const d=derivative(y.map((x,i)=>x+dt*c[i]),p);
 return y.map((x,i)=>x+dt*(a[i]+2*b[i]+2*c[i]+d[i])/6);
}
export function energy(y,p) {
 const [q1,q2,v1,v2,z=0]=y, s=springGeometry(q1,q2,p),a=axialAssembly(s.extension,z,p);
 return (p.inertia*v1*v1+(p.inertiaB??p.inertia)*v2*v2)/2 + p.gravity*(p.massMoment*(1-Math.cos(q1))+(p.massMomentB??p.massMoment)*(1-Math.cos(q2)))
  + p.stiffness*a.x*a.x/2+(p.cubic??0)*a.x**4/4
  + (p.connected&&p.mountStiffness?p.mountStiffness*a.u*a.u/2+(p.relaxationStiffness??0)*(a.x-z)**2/2:0);
}
// Linear small-angle damped normal frequencies, rad/s; not an instrument output.
export function eigenfrequencies(p) {
 const common=p.massMoment*p.gravity/p.inertia-p.damping*p.damping;
 return {common:Math.sqrt(common), differential:Math.sqrt(common+2*p.stiffness*p.arm*p.arm/p.inertia)};
}
// Contact dissipates energy at real rubber stops; ordinary measurements avoid it.
export function applyStops(y,limit,restitution=.12) {
 const next=[...y]; let contacts=0;
 for(let i=0;i<2;i++) if(Math.abs(next[i])>limit) {
  const sign=Math.sign(next[i]); next[i]=sign*limit;
  if(next[i+2]*sign>0)next[i+2]*=-restitution;
  contacts++;
 }
 return {y:next,contacts};
}

export function opticalSignals(qA,qB,t,p) {
 // Differential photodiodes behind analyzers at +/-45 degrees obey Malus' law.
 const balanced=q=>Math.cos(q-Math.PI/4)**2-Math.cos(q+Math.PI/4)**2;
 const a=balanced(qA),b=balanced(qB);
 const darkA=p.zeroA+p.driftA*Math.sin(t/31);
 const darkB=p.zeroB+p.driftB*Math.sin(t/37+.4);
 return {A:darkA+p.gainA*(a+p.mixAB*b),B:darkB+p.gainB*(b+p.mixBA*a),darkA,darkB};
}

export function interferometerSignals(travel,t,p) {
 const phase=p.phase+2*Math.PI*travel/p.pitch;
 const a=Math.sin(phase),b=Math.cos(phase);
 const darkA=p.zeroA+p.driftA*Math.sin(t/31),darkB=p.zeroB+p.driftB*Math.sin(t/37+.4);
 return {A:darkA+p.gainA*(a+p.mixAB*b),B:darkB+p.gainB*(b+p.mixBA*a),darkA,darkB};
}
