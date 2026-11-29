// Exact solution of the two real, magnetically coupled RL winding circuits.
// The secondary resistor draws current and feeds flux back into the primary.
const mul=(a,b)=>[a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]];
const div=(a,b)=>{const d=b[0]**2+b[1]**2;return [(a[0]*b[0]+a[1]*b[1])/d,(a[1]*b[0]-a[0]*b[1])/d];};
export function coupledDriveAt(seg,time,p){
 const L1=p.inductance,R1=p.resistance,L2=p.secondary.inductance,
 R2=p.secondary.resistance+seg.burden,M=seg.mutual,w=2*Math.PI*seg.frequency;
 const D=L1*L2-M*M;if(!(D>0))throw Error('Non-passive inductance matrix');
 const den=mul([R1,w*L1],[R2,w*L2]);den[0]+=w*w*M*M;
 const u=seg.output?seg.amplitude:0,I1=div([u*R2,u*w*L2],den),I2=div([0,-u*w*M],den);
 const real=(z,t)=>z[0]*Math.cos(seg.phase+w*t)-z[1]*Math.sin(seg.phase+w*t);
 const dt=time-seg.start,y1=seg.initial-real(I1,0),y2=(seg.secondaryInitial??0)-real(I2,0);
 const a=-L2*R1/D,b=M*R2/D,c=M*R1/D,d=-L1*R2/D,
 alpha=-(a+d)/2,q=Math.sqrt(((a-d)/2)**2+b*c),e1=Math.exp((-alpha+q)*dt),e2=Math.exp((-alpha-q)*dt),
 center=(e1+e2)/2,fac=q<1e-12?dt*Math.exp(-alpha*dt):(e1-e2)/(2*q);
 const current=real(I1,dt)+(center+fac*(a+alpha))*y1+fac*b*y2,
 secondary=real(I2,dt)+fac*c*y1+(center+fac*(d+alpha))*y2,
 voltage=u*Math.cos(seg.phase+w*dt),derivative=(L2*(voltage-R1*current)+M*R2*secondary)/D,
 secondaryDerivative=(-M*(voltage-R1*current)-L1*R2*secondary)/D;
 return {current,secondary,derivative,secondaryDerivative};
}
