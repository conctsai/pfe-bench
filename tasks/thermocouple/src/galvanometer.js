// Buffered moving-coil mirror detector. Dimensions mm; electrical input mV.
// No target or RNG is used by this independent instrument specification.
export const GALV=Object.freeze({
 mirror:[-180,-50,125],mirrorSize:[28,.7,28],source:[-180,-170,144],splitter:[-180,-170,125],screenY:-200,L:150,min:-20,max:400,division:.25,quantum:.05,
 kappa:.035,fieldDeg:77.5,R20:100,Tref:20,alpha:.00393,heatCapacity:1.5,heatLoss:.015,heatPower:.45,
 card:[330,-65.2,229],power:[-190,-221,28],zero:[180,-221,28],
 ports:{cold:[-191,-24,28],hot:[-163,-24,28]},
});
export function coilRatio(temperature){return 1+GALV.alpha*(temperature-GALV.Tref);}
export function advanceCoil(s,dt){
 const equilibrium=s.ambient+(s.power?GALV.heatPower/GALV.heatLoss:0);
 s.coilTemperature=equilibrium+(s.coilTemperature-equilibrium)*Math.exp(-dt*GALV.heatLoss/GALV.heatCapacity);
}
export function coilTemperatureReading(s){return Math.round(s.coilTemperature*10)/10;}
export function reflectedRay(s){
 const theta=GALV.kappa*s.coilDeflection,n=[Math.sin(theta),-Math.cos(theta),0],d=[0,1,0];
 const dot=d[0]*n[0]+d[1]*n[1]+d[2]*n[2],r=d.map((v,i)=>v-2*dot*n[i]);
 const t=(GALV.screenY-GALV.mirror[1])/r[1];
 const point=GALV.mirror.map((v,i)=>v+t*r[i]);
 const x=point[0]-GALV.mirror[0];
 return {theta,normal:n,direction:r,point,x,visible:s.power&&t>0&&Number.isFinite(x)&&x>=GALV.min&&x<=GALV.max};
}
export function spotReading(s){const r=reflectedRay(s);return r.visible?Math.round(r.x/GALV.quantum)*GALV.quantum:NaN;}
export function magneticTorqueGain(theta){
 const beta=GALV.fieldDeg*Math.PI/180;
 // (mu x B)_z for coil normal (sin theta,-cos theta,0), divided
 // by its zero-angle value. The spring torque remains linear.
 return (Math.sin(theta)*Math.sin(beta)+Math.cos(theta)*Math.cos(beta))/Math.cos(beta);
}
export function correctedSignal(x,coilC){const theta=.5*Math.atan(x/GALV.L);return theta*coilRatio(coilC)/Math.cos(theta-GALV.fieldDeg*Math.PI/180);}
export function galvanometerFixtures(){
 const out=[
  {type:'box',size:[480,30,48],pos:[10,-200,24],tag:'galvo:base',material:'black'},
  // Original buffer chassis, with an unobstructed optical bay at z=125.
  {type:'box',size:[230,105,119],pos:[45,-125,59.5],tag:'galvo:buffer',material:'black'},
  {type:'box',size:[230,105,12],pos:[45,-125,139],tag:'galvo:buffer-roof',material:'black'},
  ...[-169,-81].map(y=>({type:'box',size:[8,8,14],pos:[155,y,126],tag:'galvo:buffer-post',material:'metal'})),
  {type:'box',size:[70,42,92],pos:[-180,-49,46],tag:'galvo:case',material:'black'},
  {type:'box',size:[8,8,47],pos:[-180,-29,105.5],tag:'galvo:post',material:'metal'},
  {type:'cylinder',r:17,length:12,axis:'y',pos:[-180,-22,125],tag:'galvo:rotor-case',material:'metal'},
  {type:'cylinder',r:1.8,length:20,pos:[-180,-50,101],tag:'galvo:spindle',material:'steel'},
  {type:'box',size:[120,24,96],pos:[330,-53,207],tag:'galvo:card',material:'black'},
  {type:'box',size:[8,8,159],pos:[330,-43,79.5],tag:'galvo:card-post',material:'metal'},
  {type:'box',size:[64,30,60],pos:[-204,-166,30],tag:'galvo:lamp-foot',material:'black'},
  {type:'box',size:[5,5,99],pos:[-215,-160,109.5],tag:'galvo:lamp-post',material:'metal'},
  {type:'box',size:[5,15,6],pos:[-215,-165,156],tag:'galvo:lamp-elbow',material:'metal'},
  {type:'box',size:[40,5,6],pos:[-197.5,-170,156],tag:'galvo:lamp-arm',material:'metal'},
  {type:'cylinder',r:6,length:22,pos:[-180,-170,155],tag:'galvo:collimator',material:'black'},
  {type:'box',size:[452,5,6],pos:[10,-200,97],tag:'galvo:frame-bottom',material:'metal'},
  {type:'box',size:[452,5,6],pos:[10,-200,153],tag:'galvo:frame-top',material:'metal'},
  ...[-213,233].map(x=>({type:'box',size:[6,5,50],pos:[x,-200,125],tag:'galvo:frame-side',material:'metal'})),
  ...[-205,225].map(x=>({type:'box',size:[8,8,49],pos:[x,-195,72.5],tag:'galvo:screen-post',material:'metal'})),
  {type:'box',size:[440,.1,50],pos:[10,-200,125],tag:'galvo:screen',hidden:true},
  // A very thin clear cover protects the moving rotor from the probes.
  {type:'box',size:[124,.1,38],pos:[-180,-70,126],tag:'galvo:window',hidden:true},
  {type:'box',size:[124,.1,38],pos:[-180,-14,126],tag:'galvo:window-back',hidden:true},
  ...[-242,-118].map(x=>({type:'box',size:[.1,56,38],pos:[x,-42,126],tag:'galvo:window-side',hidden:true})),
  ...[107,145].map(z=>({type:'box',size:[124,56,.1],pos:[-180,-42,z],tag:'galvo:window-edge',hidden:true})), 
 ];return out;
}
