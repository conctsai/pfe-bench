import {windingSign} from '../hall-gradient/geometry.js';

// SI electromagnetic quantities; geometry exposed to world/render is in mm.
export const Q=1.602176634e-19,MU0=1.25663706212e-6;
export const CENTER=[0,0,160],COIL={inner:82,outer:98,depth:14,separation:90};
export function rotation(a){const x=a*Math.PI/180;return {normal:[0,-Math.sin(x),Math.cos(x)],transverse:[0,Math.cos(x),Math.sin(x)]};}
// Finite annular winding: midpoint quadrature over rectangular cross-section,
// periodic trapezoidal Biot-Savart integration around each filament. No target
// field is injected: turns, current, geometry and sample pose determine B.
export function fieldAt(point,turns,current,{azimuths=96,layers=3,upperTurns=turns,upperCurrent=current}={}){
 const out=[0,0,0],p=point.map(v=>v*.001),c=CENTER.map(v=>v*.001),dphi=2*Math.PI/azimuths;
 for(const [side,I,w] of [[-1,current,turns/(layers*layers)],[1,upperCurrent,upperTurns/(layers*layers)]]){
  if(I===0)continue;
  for(let ir=0;ir<layers;ir++)for(let iz=0;iz<layers;iz++){
  const R=(COIL.inner+(ir+.5)*(COIL.outer-COIL.inner)/layers)*.001,z=c[2]+(side*COIL.separation/2-COIL.depth/2+(iz+.5)*COIL.depth/layers)*.001;
  for(let j=0;j<azimuths;j++){const a=(j+.5)*dphi,cs=Math.cos(a),sn=Math.sin(a),rx=p[0]-c[0]-R*cs,ry=p[1]-c[1]-R*sn,rz=p[2]-z,lx=-R*sn*dphi,ly=R*cs*dphi,f=MU0/(4*Math.PI)*I*w/(rx*rx+ry*ry+rz*rz)**1.5;out[0]+=ly*rz*f;out[1]+=-lx*rz*f;out[2]+=(lx*ry-ly*rx)*f;}
  }
 }
 return out;
}
const cache=new WeakMap();
export function sampleField(s,id,current=s.coilActual){
 const upper=s.gradient?.upperTurns,key=[id,s.turns,upper,s.x,s.y,s.z,s.angle].join();
 let coeff=cache.get(s);
 if(coeff?.key!==key){
  const p=sampleCenter(s,id),{normal,transverse}=rotation(s.angle);
  let lowerB=0,upperB=0;
  const component=v=>v.reduce((sum,value,i)=>sum+value*normal[i],0)/9;
  for(const x of [-8/3,0,8/3])for(const y of [-2,0,2]){
   const xyz=[p[0]+x,p[1]+y*transverse[1],p[2]+y*transverse[2]];
   lowerB+=component(fieldAt(xyz,s.turns,1,upper?{upperCurrent:0}:undefined));
   if(upper)upperB+=component(fieldAt(xyz,s.turns,0,{upperCurrent:1,upperTurns:upper}));
  }
  coeff={key,lowerB,upperB};cache.set(s,coeff);
 }
 return coeff.lowerB*current+coeff.upperB*(s.gradient?.upperActual??0);
}
export const sampleCenter=(s,id)=>[s.x+(id==='R'?-20:20),s.y,s.z];
export function voltageTerms(s){const id=s.selected,I=s.power?s.sampleCurrent*.001*(s.sampleReverse?-1:1):0,B=sampleField(s,id),p=s.samples[id],K=id==='R'?s.referenceK:1/(Q*s.n*s.thickness*.001);
 // Uniform rectangular single-carrier Hall bar: rho_xy = R_H B. A displaced
 // pair of transverse contacts samples rho_xx J_x delta_x in addition to V_H.
 const R=p.rho*(p.contactOffset*.001)/(.006*s.thickness*.001),hall=K*I*B*(s.heatResponse?1+s.heatResponse[id].linear*s.heating+s.heatResponse[id].quadratic*s.heating*s.heating:1),longitudinal=I*R,thermal=p.thermal+p.seebeck*s.heating,nernst=p.nernst*B;
 return {hall,longitudinal,thermal,nernst,B,I,total:hall+longitudinal+thermal+nernst+s.zeroAdjust*.001};
}
export function settle(s,dt){const target=s.power?s.coilCurrent*(s.coilReverse?-1:1):0;s.coilActual=target+(s.coilActual-target)*Math.exp(-dt/.18);if(s.gradient){
 const upperTarget=target*windingSign(s.gradient.selector);
 s.gradient.upperActual=upperTarget+(s.gradient.upperActual-upperTarget)*Math.exp(-dt/.24);
 }const p=s.samples[s.selected],heat=(s.power?s.sampleCurrent*.001:0)**2*p.rho*.008/(.006*s.thickness*.001)/.01;s.heating=heat+(s.heating-heat)*Math.exp(-dt/(s.heatResponse?.7:5));const targetV=s.power?voltageTerms(s).total*1000:0;s.indication=targetV+(s.indication-targetV)*Math.exp(-dt/(s.instrument.meter==='analog'?.3:.12));s.time+=dt;}
export const RANGES=[20,100,500];
export function meterReading(s){if(!s.power)return null;const r=RANGES[s.range];if(Math.abs(s.indication)>r)return null;const resolution=s.instrument.meter==='digital'?.001:r/500;return Math.round(s.indication/resolution)*resolution;}
export const currentReading=s=>Math.round(Math.abs(s.coilActual)*1000)/1000;
export const sampleCurrentReading=s=>s.power?Math.round(s.sampleCurrent*1000)/1000:0;
