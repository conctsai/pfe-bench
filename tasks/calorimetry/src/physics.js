import {THREE} from '../shared/stage.js';
import {SPECIMEN as M,HOT,CUP} from './geometry.js';
import {mixingGrid,finiteMixingStep} from './mixing-finite.js';
import {mixingNativeBound} from './spatial-estimator.js';
export const CW=4184;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const fullArea=(2*Math.PI*M.r*M.height+2*Math.PI*M.r*M.r)*1e-6;
export const volume=Math.PI*M.r*M.r*M.height;
// Equal-area surface and volume quadrature. Upright immersion is analytic.
const surface=[],inside=[];
for(let j=0;j<12;j++)for(let k=0;k<64;k++){let a=(k+.5)*2*Math.PI/64;surface.push({p:[M.r*Math.cos(a),M.r*Math.sin(a),-M.height/2+(j+.5)*M.height/12],w:2*Math.PI*M.r*M.height/(12*64)});}
for(const z of [-M.height/2,M.height/2])for(let j=0;j<8;j++)for(let k=0;k<64;k++){let r=M.r*Math.sqrt((j+.5)/8),a=(k+.5)*2*Math.PI/64;surface.push({p:[r*Math.cos(a),r*Math.sin(a),z],w:Math.PI*M.r*M.r/(8*64)});}
for(let j=0;j<12;j++)for(let r=0;r<6;r++)for(let k=0;k<32;k++){const rad=M.r*Math.sqrt((r+.5)/6),a=(k+.5)*Math.PI*2/32;inside.push([rad*Math.cos(a),rad*Math.sin(a),-M.height/2+(j+.5)*M.height/12]);}
function transformed(s,points){const p=s.specimen.pose,q=new THREE.Quaternion().setFromEuler(new THREE.Euler(p.pitch*Math.PI/180,p.yaw*Math.PI/180,p.roll*Math.PI/180));return points.map(v=>new THREE.Vector3(...v).applyQuaternion(q).add(new THREE.Vector3(p.x,p.y,p.z)).toArray());}
export function immersion(s){
 const p=s.specimen.pose,up=Math.abs(Math.sin(p.pitch*Math.PI/180))+Math.abs(Math.sin(p.yaw*Math.PI/180))<1e-8;
 const surf=up?null:transformed(s,surface.map(x=>x.p)),vol=up?null:transformed(s,inside);
 function portion(b,level){
  if(up&&Math.hypot(p.x-b.x,p.y-b.y)+M.r<b.inner-.1){const depth=clamp(level-(p.z-M.height/2),0,M.height),area=(2*Math.PI*M.r*depth+(depth>0?Math.PI*M.r*M.r:0)+(depth>=M.height?Math.PI*M.r*M.r:0))*1e-6;return {area,volume:depth*Math.PI*M.r*M.r};}
  if(Math.hypot(p.x-b.x,p.y-b.y)>b.inner+M.height+M.r)return {area:0,volume:0};
  const wet=v=>v[2]>b.bottom&&v[2]<level&&Math.hypot(v[0]-b.x,v[1]-b.y)<b.inner;
  const sp=surf??transformed(s,surface.map(x=>x.p)),vp=vol??transformed(s,inside);
  return {area:sp.reduce((sum,v,i)=>sum+(wet(v)?surface[i].w*1e-6:0),0),volume:vp.filter(wet).length/inside.length*volume};
 }
 let level=CUP.bottom+s.waterMass*1e6/(Math.PI*CUP.inner*CUP.inner),v=0;
 for(let i=0;i<8;i++){v=portion(CUP,level).volume;level=CUP.bottom+(s.waterMass*1e6+v)/(Math.PI*CUP.inner*CUP.inner);}
 const cup=portion(CUP,level),hot=portion(HOT,HOT.water);return {cupArea:cup.area,hotArea:hot.area,airArea:Math.max(0,fullArea-cup.area-hot.area),cupFraction:cup.area/fullArea,hotFraction:hot.area/fullArea,waterLevel:level,displacedVolume:v};
}
export function nativeReading(s,id){
 const T=id==='cup'?s.probeTemperature:id==='hot'?s.hotTemperature:id==='ambient'?s.ambient:null;
 if(T===null)throw Error('No native temperature display');const resolution=id==='ambient'||s.instrument.thermometer==='digital'?.01:.05;return Math.round(T/resolution)*resolution;
}
export function clockReading(s){return Math.floor(s.clockElapsed*100+1e-7)/100;}
export function energy(s){
 const metal=s.metalCells?s.metalCells.reduce((a,T,i)=>a+T*mixingGrid.cells[i].fraction,0):s.specimen.temperature;
 const water=s.waterLayers?(s.waterLayers[0]+s.waterLayers[1])/2:s.waterTemperature;
 return s.specimen.mass*s.specimen.c*metal+s.waterMass*CW*water+s.cupCapacity*s.cupTemperature;
}
export function derivative(s,T,wet){
 const [Tm,Tw,Tc,Tp]=T,Cm=s.specimen.mass*s.specimen.c,Cw=s.waterMass*CW;
 const h=700+2400*Math.sqrt((s.motorOn&&!s.stalled?s.rpm:0)/600),gm=wet.cupArea*h,gh=wet.hotArea*2200,ga=wet.airArea*9;
 const Qm=gm*(Tm-Tw),Qh=gh*(s.hotTemperature-Tm),Qa=ga*(s.ambient-Tm),Qc=s.cupConductance*(Tw-Tc),loss=s.lossCoefficient*(Tw-s.ambient);
 return {d:[(-Qm+Qh+Qa)/Cm,(Qm-Qc-loss)/Cw,Qc/s.cupCapacity,(Tw-Tp)/(s.instrument.thermometer==='digital'?.4:1)],external:Qh+Qa-loss,loss,hot:Qh,air:Qa};
}
export function advanceThermal(s,seconds,maxStep=.02){
 const wet=immersion(s);
 if(s.metalCells)return finiteMixingStep(s,seconds,maxStep,wet);
 const n=Math.max(1,Math.ceil(seconds/maxStep)),dt=seconds/n;
 for(let k=0;k<n;k++){
  const T=[s.specimen.temperature,s.waterTemperature,s.cupTemperature,s.probeTemperature],a=derivative(s,T,wet),b=derivative(s,T.map((v,i)=>v+a.d[i]*dt/2),wet),c=derivative(s,T.map((v,i)=>v+b.d[i]*dt/2),wet),d=derivative(s,T.map((v,i)=>v+c.d[i]*dt),wet),out=T.map((v,i)=>v+dt*(a.d[i]+2*b.d[i]+2*c.d[i]+d.d[i])/6);
  [s.specimen.temperature,s.waterTemperature,s.cupTemperature,s.probeTemperature]=out;
  for(const [key,field]of [['externalEnergy','external'],['heatLoss','loss'],['bathEnergy','hot'],['airEnergy','air']])s[key]+=dt*(a[field]+2*b[field]+2*c[field]+d[field])/6;
  s.time+=dt;if(s.clockRunning)s.clockElapsed+=dt;s.stirAngle=(s.stirAngle+(s.motorOn&&!s.stalled?s.rpm:0)*Math.PI/30*dt)%(2*Math.PI);
 }
}
// Observable-data cooling correction: late exponential cooling gives k=K/Ctot.
// Integrating energy eliminates unknown K without consulting hidden c or K.
export function estimateSpecificHeat(rows,{hot,initial,ambient,mass,waterMass,cupCapacity,tailSpan=40,resolution=.01,massUncertainty=.00005}){
 if(rows.length<20)throw Error('Insufficient temperature-time samples');
 const tail=rows.filter(r=>r.t>=rows.at(-1).t-tailSpan&&r.T>ambient+.1),meanT=tail.reduce((a,r)=>a+r.t,0)/tail.length,meanY=tail.reduce((a,r)=>a+Math.log(r.T-ambient),0)/tail.length;
 const slope=tail.reduce((a,r)=>a+(r.t-meanT)*(Math.log(r.T-ambient)-meanY),0)/tail.reduce((a,r)=>a+(r.t-meanT)**2,0),k=Math.max(0,-slope);
 let integral=0;for(let i=1;i<rows.length;i++)integral+=(rows[i].t-rows[i-1].t)*((rows[i].T+rows[i-1].T)/2-ambient);
 const final=rows.at(-1).T,correction=k*integral,C0=waterMass*CW+cupCapacity;
 const fit={c:C0*(final-initial+correction)/(mass*(hot-final-correction)),k,integral,final,correction,uncorrected:C0*(final-initial)/(mass*(hot-final))};
 return {...fit,...mixingNativeBound(rows,{hot,initial,ambient,mass,waterMass,cupCapacity,tailSpan,resolution,massUncertainty},fit)};
}
