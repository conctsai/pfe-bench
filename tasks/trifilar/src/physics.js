export const G=9.80665;
export const rad=x=>x*Math.PI/180;
export function specimen(m,f){
 // Sealed annular carrier plus two excess-density annular regions. Their masses
 // generate inertia; no period or readout is stored as a target.
 const pieces=[{mass:m*.12,inner:.025,outer:.072,height:.018},{mass:m*.88*f,inner:.027,outer:.043,height:.014},{mass:m*.88*(1-f),inner:.052,outer:.070,height:.014}];
 return {pieces,I:pieces.reduce((a,p)=>a+p.mass*(p.inner*p.inner+p.outer*p.outer)/2,0),Ix:pieces.reduce((a,p)=>a+p.mass*(3*(p.inner*p.inner+p.outer*p.outer)+p.height*p.height)/12,0)};
}
export function platformInertia(m){
 const post=.025,arm=.070,pin=.061,disc=m-2*post-2*arm-pin;
 return disc*.125**2/2+2*post*(.114**2+.0035**2/2)+2*arm*(.085**2+(.040**2+.070**2)/12)+pin*.0245**2/2;
}
export function geometry(s,theta=s.theta){
 const R=s.upperRadius/1000,r=s.lowerRadius/1000,H=s.height/1000,A=R*r,L2=H*H+(R-r)**2;
 const h=Math.sqrt(L2-R*R-r*r+2*A*Math.cos(theta)),zp=A*Math.sin(theta)/h,zpp=A*Math.cos(theta)/h+A*A*Math.sin(theta)**2/h**3;
 return {h,z:(.9-h-.008)*1000,zp,zpp,L:Math.sqrt(L2)};
}
export function acceleration(s,theta,omega,mass,J){const g=geometry(s,theta);return -(mass*g.zp*g.zpp*omega*omega+mass*G*g.zp+s.damping*J*omega)/(J+mass*g.zp*g.zp);}
export function step(s,dt,mass,J){
 const a=(q,v)=>acceleration(s,q,v,mass,J),q=s.theta,v=s.omega,k1=a(q,v),v2=v+k1*dt/2,k2=a(q+v*dt/2,v2),v3=v+k2*dt/2,k3=a(q+v2*dt/2,v3),v4=v+k3*dt,k4=a(q+v3*dt,v4);
 return {theta:q+dt*(v+2*v2+2*v3+v4)/6,omega:v+dt*(k1+2*k2+2*k3+k4)/6};
}
export function energy(s,mass,J){const q=geometry(s);return .5*(J+mass*q.zp*q.zp)*s.omega*s.omega+mass*G*(s.height/1000-q.h);}
export function clockReading(s){return s.instrument.timer==='analog'?Math.round(s.clock*5)/5:Math.floor((s.clock+1e-7)*100)/100;}
export function fromPeriods({R,r,H,m0,m,T0,T1}){return G*R*r*((m0+m)*T1*T1-m0*T0*T0)/(4*Math.PI**2*H);}
