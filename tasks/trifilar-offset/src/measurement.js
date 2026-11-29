import {G,geometry} from '../trifilar/physics.js';

export function sealedCylinder(mass,fraction,radius=30){
 // Effective material masses in the sealed central and annular chambers.
 const r=radius/1000,wall=.0016,half=.014,metal=2700;
 const faces=2*Math.PI*r*r*wall*metal;
 const sleeve=Math.PI*(r*r-(r-wall)**2)*(2*half-2*wall)*metal;
 const payload=mass-faces-sleeve,center=.0205;
 return .5*(faces*r*r+sleeve*(r*r+(r-wall)**2)
  +payload*fraction*center**2+payload*(1-fraction)*(center**2+(r-wall)**2));
}

export function calibrationModel(deckMass,carriageMass){
 const bar=.07,shaft=.05,block=.02,vane=.01,hub=.038;
 const m0=deckMass+2*bar+shaft+4*block+vane+hub+2*carriageMass;
 const fixed=deckMass*.125**2/2+2*bar*(.2**2/12+.016**2)
  +shaft*.207**2/12+2*block*(.022**2+.088**2)+vane*.138**2
  +hub*.024**2/2+2*carriageMass*(.02**2+.052**2)/12;
 return {m0,carriageMass,fixed};
}

export function calibrationReading(s){
 const quant=(x,step)=>Math.round(x/step)*step;
 return {
  R:s.upperRadius/1000,r:s.lowerRadius/1000,H:s.height/1000,
  m0:quant(s.calibration.m0,.001),mc:quant(s.calibration.carriageMass,.001),
  J:quant(s.calibration.fixed,.000001)
 };
}

export function specificInertia({R,r,H},period){return G*R*r*period**2/(4*Math.PI**2*H);}

export function measurePair(calibration,rows){
 if(rows.length!==2||rows.some(row=>row.offset<=0||row.period<=0))throw Error('Two positive period measurements required');
 const {m0,mc,J}=calibration;
 const [a,b]=rows.map(row=>{
  const q=specificInertia(calibration,row.period),d2=(row.offset/1000)**2;
  return {x:d2-q,y:m0*q-J-2*mc*d2};
 });
 if(Math.abs(b.x-a.x)<1e-5)throw Error('Offsets do not resolve a mass difference');
 const m=(b.y-a.y)/(2*(b.x-a.x)),I=(a.y-2*m*a.x)/2;
 if(!(I>0&&m>0))throw Error('Inconsistent period measurements');
 return {m,I};
}

// Independent energy quadrature for a finite-amplitude reference check.
export function finitePeriod(s,J,mass,amplitude){
 if(amplitude<=0)return 2*Math.PI*Math.sqrt((J/mass)*(s.height/1000)/(G*s.upperRadius*s.lowerRadius/1e6));
 const edge=geometry(s,amplitude).h,n=512;
 let sum=0;
 for(let i=0;i<n;i++){
  const u=Math.PI/2*(i+.5)/n,theta=amplitude*Math.sin(u),g=geometry(s,theta);
  sum+=amplitude*Math.cos(u)*Math.sqrt((J/mass+g.zp**2)/(2*G*(g.h-edge)));
 }
 return sum*2*Math.PI/n;
}
