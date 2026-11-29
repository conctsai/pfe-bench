import {THREE} from '../shared/stage.js';
import {SPECIMEN as M,HOT,CUP,STIRRER,WATER_PROBE} from './geometry.js';
import {cylinderGrid,exchange,overlap} from './thermal-grid.js';
export const mixingGrid=cylinderGrid({radius:M.r*1e-3,height:M.height*1e-3,bottom:-M.height*.0005});
const pi=Math.PI,CW=4184;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
// Surface quadrature is used only for tilted / off-axis intersections. The
// ordinary upright, clear-bore placement uses exact cylindrical intersections.
const surface=[],volumePoints=[];
for(const c of mixingGrid.cells) {
 const z0=c.lo*1000,z1=c.hi*1000;
 if(c.j===1)for(let iz=0;iz<8;iz++)for(let a=0;a<64;a++) {
  const angle=(a+.5)*2*pi/64;
  surface.push({i:c.index,p:[M.r*Math.cos(angle),M.r*Math.sin(angle),z0+(iz+.5)*(z1-z0)/8],A:2*pi*M.r*(z1-z0)*1e-6/(8*64),d:(M.r*1e-3-c.radius)});
 }
 for(const z of [c.z===0?z0:null,c.z===3?z1:null])if(z!==null)
  for(let ir=0;ir<8;ir++)for(let a=0;a<64;a++) {
   const r=Math.sqrt(c.ri**2+(ir+.5)/8*(c.ro**2-c.ri**2))*1000,angle=(a+.5)*2*pi/64;
   surface.push({i:c.index,p:[r*Math.cos(angle),r*Math.sin(angle),z],A:c.area/(8*64),d:mixingGrid.dz/2});
  }
}
for(let iz=0;iz<32;iz++)for(let ir=0;ir<8;ir++)for(let a=0;a<32;a++) {
 const r=M.r*Math.sqrt((ir+.5)/8),angle=(a+.5)*2*pi/32;
 volumePoints.push([r*Math.cos(angle),r*Math.sin(angle),-M.height/2+(iz+.5)*M.height/32]);
}
export function mixingContacts(s,wet) {
 const p=s.specimen.pose,q=new THREE.Quaternion().setFromEuler(new THREE.Euler(p.pitch*pi/180,p.yaw*pi/180,p.roll*pi/180));
 const transform=v=>new THREE.Vector3(...v).applyQuaternion(q).add(new THREE.Vector3(p.x,p.y,p.z)).toArray();
 const upright=Math.abs(p.pitch)+Math.abs(p.yaw)<1e-9;
 const clear=b=>Math.hypot(p.x-b.x,p.y-b.y)+M.r<b.inner-.1;
 let vp;
 function displacedBelow(z) {
  if(upright&&clear(CUP))return pi*M.r*M.r*overlap(p.z-M.height/2,p.z+M.height/2,CUP.bottom,z);
  if(Math.hypot(p.x-CUP.x,p.y-CUP.y)>CUP.inner+M.height+M.r)return 0;
  vp??=volumePoints.map(transform);
  return vp.filter(v=>v[2]>CUP.bottom&&v[2]<z&&Math.hypot(v[0]-CUP.x,v[1]-CUP.y)<CUP.inner).length/vp.length*mixingGrid.volume*1e9;
 }
 // Each layer contains exactly half the liquid mass, irrespective of displacement.
 let lo=CUP.bottom,hi=wet.waterLevel;
 for(let n=0;n<40;n++){const z=(lo+hi)/2,V=pi*CUP.inner**2*(z-CUP.bottom)-displacedBelow(z);if(V<s.waterMass*5e5)lo=z;else hi=z;}
 const split=(lo+hi)/2,links=[];
 const regions=[{id:'lower',b:CUP,lo:CUP.bottom,hi:split},{id:'upper',b:CUP,lo:split,hi:wet.waterLevel},{id:'hot',b:HOT,lo:HOT.bottom,hi:HOT.water}];
 if(upright&&[CUP,HOT].every(b=>clear(b)||Math.hypot(p.x-b.x,p.y-b.y)>b.inner+M.r)) {
  for(const c of mixingGrid.cells) {
   const z0=p.z+c.lo*1000,z1=p.z+c.hi*1000;
   function face(area,d,z,side=false) {
    let dry=area;
    for(const reg of regions)if(clear(reg.b)) {
     const a=side?area*overlap(z0,z1,reg.lo,reg.hi)/(z1-z0):(z>reg.lo&&z<=reg.hi?area:0);
     if(a>0){links.push({i:c.index,to:reg.id,A:a,d});dry-=a;}
    }
    if(dry>1e-15)links.push({i:c.index,to:'air',A:dry,d});
   }
   if(c.j===1)face(2*pi*M.r*1e-3*mixingGrid.dz,M.r*1e-3-c.radius,0,true);
   if(c.z===0)face(c.area,mixingGrid.dz/2,z0);
   if(c.z===3)face(c.area,mixingGrid.dz/2,z1);
  }
 } else {
  for(const f of surface) {
   const v=transform(f.p),reg=regions.find(r=>v[2]>r.lo&&v[2]<=r.hi&&Math.hypot(v[0]-r.b.x,v[1]-r.b.y)<r.b.inner);
   links.push({i:f.i,to:reg?.id??'air',A:f.A,d:f.d});
  }
 }
 const probeLow=overlap(WATER_PROBE.tip,WATER_PROBE.tip+WATER_PROBE.bulbLength,CUP.bottom,split)/WATER_PROBE.bulbLength;
 const wallLow=(2*pi*CUP.inner*(split-CUP.bottom)+pi*CUP.inner**2)/(2*pi*CUP.inner*(wet.waterLevel-CUP.bottom)+pi*CUP.inner**2);
 const occupied=displacedBelow(split+.05)-displacedBelow(split-.05);
 const freeArea=Math.max(pi*CUP.inner**2-occupied/.1,.1*pi*CUP.inner**2)*1e-6;
 return {links,split,probeLow,wallLow,freeArea,height:(wet.waterLevel-CUP.bottom)*1e-3};
}
export function mixingRates(s,T,contact) {
 const k=s.thermalConductivity,Cm=s.specimen.mass*s.specimen.c,Cw=s.waterMass*CW;
 const power=Array(11).fill(0),rpm=s.motorOn&&!s.stalled?s.rpm:0;
 for(const e of mixingGrid.edges)exchange(power,e.a,e.b,k*e.shape,T);
 let hot=0,air=0;
 const h=700+2400*Math.sqrt(rpm/600);
 for(const f of contact.links) {
  const j=f.to==='lower'?8:f.to==='upper'?9:null;
  const ext=f.to==='hot'?s.hotTemperature:s.ambient;
  const hc=j!==null?h:f.to==='hot'?2200:9;
  // Convection at the physical face in series with the half-cell conduction.
  const conductance=f.A/(1/hc+f.d/k),q=conductance*((j===null?ext:T[j])-T[f.i]);
  power[f.i]+=q;
  if(j!==null)power[j]-=q;else if(f.to==='hot')hot+=q;else air+=q;
 }
 // Molecular conduction plus overturning ONLY for buoyantly unstable water.
 // The natural circulation estimate uses a free-fall velocity with entrainment
 // 0.06; the bar's pumped volume uses flow number 0.15 and its actual rotation.
 const molecular=.6*contact.freeArea/(contact.height/2);
 const buoyancy=1000*CW*contact.freeArea*.06*Math.sqrt(9.81*2.6e-4*contact.height*Math.max(0,T[8]-T[9]));
 const D=Math.hypot(STIRRER.size[0],STIRRER.size[1])*1e-3;
 const forced=1000*CW*.15*(rpm/60)*D**3;
 exchange(power,8,9,molecular+buoyancy+forced,T);
 let loss=0;
 for(const [i,f]of [[8,contact.wallLow],[9,1-contact.wallLow]]) {
  exchange(power,i,10,s.cupConductance*f,T);
  const q=s.lossCoefficient*f*(T[i]-s.ambient);power[i]-=q;loss+=q;
 }
 const capacities=[...mixingGrid.cells.map(c=>Cm*c.fraction),Cw/2,Cw/2,s.cupCapacity];
 const sampled=contact.probeLow*T[8]+(1-contact.probeLow)*T[9];
 return {d:[...power.map((q,i)=>q/capacities[i]),(sampled-T[11])/(s.instrument.thermometer==='digital'?.4:1)],external:hot+air-loss,hot,air,loss,
  mixing:{molecular,buoyancy,forced},sampled};
}
export function finiteMixingStep(s,seconds,maxStep,wet) {
 const contact=mixingContacts(s,wet),Cm=s.specimen.mass*s.specimen.c;
 const minC=Math.min(...mixingGrid.cells.map(c=>Cm*c.fraction));
 const maxG=Math.max(...mixingGrid.cells.map(c=>mixingGrid.edges.filter(e=>e.a===c.index||e.b===c.index).reduce((a,e)=>a+e.shape*s.thermalConductivity,0)));
 const n=Math.max(1,Math.ceil(seconds/Math.min(maxStep,.3*minC/Math.max(1,maxG)))),dt=seconds/n;
 for(let nstep=0;nstep<n;nstep++) {
  const T=[...s.metalCells,...s.waterLayers,s.cupTemperature,s.probeTemperature];
  const a=mixingRates(s,T,contact),b=mixingRates(s,T.map((v,i)=>v+dt*a.d[i]/2),contact),c=mixingRates(s,T.map((v,i)=>v+dt*b.d[i]/2),contact),d=mixingRates(s,T.map((v,i)=>v+dt*c.d[i]),contact);
  const out=T.map((v,i)=>v+dt*(a.d[i]+2*b.d[i]+2*c.d[i]+d.d[i])/6);
  s.metalCells=out.slice(0,8);s.waterLayers=out.slice(8,10);s.cupTemperature=out[10];s.probeTemperature=out[11];
  for(const [key,field]of [['externalEnergy','external'],['heatLoss','loss'],['bathEnergy','hot'],['airEnergy','air']])s[key]+=dt*(a[field]+2*b[field]+2*c[field]+d[field])/6;
  s.time+=dt;if(s.clockRunning)s.clockElapsed+=dt;s.stirAngle=(s.stirAngle+(s.motorOn&&!s.stalled?s.rpm:0)*pi/30*dt)%(2*pi);
 }
 // These aggregate diagnostics are NOT native observations.
 s.specimen.temperature=s.metalCells.reduce((a,T,i)=>a+T*mixingGrid.cells[i].fraction,0);
 s.waterTemperature=(s.waterLayers[0]+s.waterLayers[1])/2;
}
