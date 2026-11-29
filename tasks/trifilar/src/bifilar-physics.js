import {G} from './physics.js';
import {suspension} from './bifilar-geometry.js';
export {G};

// h^2 = L^2 - R^2 - r^2 + 2Rr cos(theta-alpha).
// z = z_top - h - h_case/2.  V = M g (h0-h).
// The vertical centre-of-mass motion contributes M z'^2 to the kinetic metric.
export function acceleration(s,theta,omega,M,J) {
 const {zp,zpp}=suspension(s,theta);
 return -(M*zp*zpp*omega*omega+M*G*zp+s.damping*J*omega)/(J+M*zp*zp);
}
export function kineticMetric(s,M,J,theta=s.theta) {
 const {zp}=suspension(s,theta);
 return J+M*zp*zp;
}
export function integrate(s,dt,M,J) {
 const q=s.theta,v=s.omega;
 const a=(x,w)=>acceleration(s,x,w,M,J);
 const a1=a(q,v),v2=v+a1*dt/2;
 const a2=a(q+v*dt/2,v2),v3=v+a2*dt/2;
 const a3=a(q+v2*dt/2,v3),v4=v+a3*dt;
 const a4=a(q+v3*dt,v4);
 return {theta:q+dt*(v+2*v2+2*v3+v4)/6,omega:v+dt*(a1+2*a2+2*a3+a4)/6};
}
export function mechanicalEnergy(s,M,J) {
 return .5*kineticMetric(s,M,J)*s.omega*s.omega+M*G*suspension(s).rise;
}
export function lineTension(s,M,J) {
 const g=suspension(s),dd=s.brake||s.held?0:acceleration(s,s.theta,s.omega,M,J);
 const zdd=g.zpp*s.omega*s.omega+g.zp*dd;
 return M*(G+zdd)*g.L/(2*g.h);
}
// Small-angle inverse for PARALLEL strings: a is half the full attachment span,
// and T is a complete return to the same angle in the same direction.
export function inertiaFromPeriod({massKg,halfSpacingM,lengthM,periodS}) {
 return massKg*G*halfSpacingM**2*periodS**2/(4*Math.PI**2*lengthM);
}
