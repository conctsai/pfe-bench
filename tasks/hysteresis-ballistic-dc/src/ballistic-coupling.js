import {MU0} from './physics.js';

// Neumann's integral for coaxial circular turns, then a uniform axial
// winding-density quadrature. Different radii keep every integrand finite.
export function coaxialMutual(a,b,z,angular=192){
 let sum=0;
 for(let j=0;j<angular;j++){
  const p=2*Math.PI*(j+.5)/angular,c=Math.cos(p);
  sum+=c/Math.sqrt(a*a+b*b-2*a*b*c+z*z);
 }
 return MU0*Math.PI*a*b*sum/angular;
}
export function solenoidMutual(g,axial=48,angular=192){
 let sum=0;
 const np=g.primaryLayers??1,ns=g.secondaryLayers??1;
 // The axial double integral has only 2n-1 distinct separations.
 for(let p=0;p<np;p++)for(let s=0;s<ns;s++)for(let d=0;d<axial;d++){
  const a=g.primaryRadius+(p-(np-1)/2)*(g.primaryLayerPitch??0);
  const b=g.secondaryRadius+(s-(ns-1)/2)*(g.secondaryLayerPitch??0);
  sum+=(d===0?axial:2*(axial-d))*coaxialMutual(a,b,d*g.length/axial,angular);
 }
 return g.primaryTurns*g.secondaryTurns*sum/(axial*axial*np*ns);
}
export function solenoidSelf(g,primary=true,angular=512){
 const layers=primary?g.primaryLayers:g.secondaryLayers,turns=primary?g.primaryTurns:g.secondaryTurns;
 const radius=primary?g.primaryRadius:g.secondaryRadius,pitch=primary?g.primaryLayerPitch:g.secondaryLayerPitch;
 const wire=primary?g.primaryWireRadius:g.secondaryWireRadius,n=turns/layers;
 let sum=0;
 for(let p=0;p<layers;p++)for(let s=0;s<layers;s++)for(let d=0;d<n;d++){
  const a=radius+(p-(layers-1)/2)*pitch,b=radius+(s-(layers-1)/2)*pitch;
  // Thin round-wire self term includes the DC internal inductance.
  const mutual=p===s&&d===0?MU0*a*(Math.log(8*a/wire)-1.75):coaxialMutual(a,b,d*g.length/n,angular);
  sum+=(d===0?n:2*(n-d))*mutual;
 }
 return sum;
}
export const windingResistance=g=>1.724e-8*g.primaryTurns*2*Math.PI*g.primaryRadius/(Math.PI*g.primaryWireRadius**2);
