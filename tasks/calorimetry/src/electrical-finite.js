import {G,tipHeight} from './electrical-geometry.js';
import {cylinderGrid,exchange,overlap} from './thermal-grid.js';
const pi=Math.PI;
export const blockGrid=cylinderGrid({radius:G.blockR*1e-3,height:G.blockH*1e-3,bottom:G.blockBottom*1e-3,
 bores:[{radius:G.heaterBoreR*1e-3,depth:G.boreDepth*1e-3},{radius:G.probeBoreR*1e-3,depth:G.boreDepth*1e-3}]});
export const probeSegments=Array.from({length:7},(_,i)=>{
 const lo=i===0?0:G.probeBulbLength+(i-1)*(G.probeLength-G.probeBulbLength)/6;
 const hi=i===0?G.probeBulbLength:G.probeBulbLength+i*(G.probeLength-G.probeBulbLength)/6;
 return {lo:lo*1e-3,hi:hi*1e-3,capacity:i===0?G.probeBulbCapacity:(G.probeCapacity-G.probeBulbCapacity)/6};
});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function finiteContacts(s) {
 const base=(G.blockBottom+G.blockH-G.boreDepth)*1e-3,top=(G.blockBottom+G.blockH)*1e-3;
 const htip=tipHeight('heater',s.drive.heater.position)*1e-3,ptip=tipHeight('probe',s.drive.probe.position)*1e-3;
 const heater=blockGrid.cells.filter(c=>c.j===0).map(c=>({i:c.index,length:overlap(htip,htip+G.heaterLength*1e-3,Math.max(c.lo,base),c.hi)}));
 const probe=probeSegments.map(seg=>blockGrid.cells.filter(c=>c.j===0).map(c=>({i:c.index,length:overlap(ptip+seg.lo,ptip+seg.hi,Math.max(c.lo,base),c.hi)})));
 return {heater,probe,heaterOutside:G.heaterLength*1e-3-overlap(htip,htip+G.heaterLength*1e-3,base,top),
  probeOutside:probeSegments.map(seg=>seg.hi-seg.lo-overlap(ptip+seg.lo,ptip+seg.hi,base,top))};
}
export function finiteBlockLoss(s,p,B) {
 const r=G.blockR*1e-3,h=G.blockH*1e-3,ri=G.jacketInner*1e-3,ro=G.jacketOuter*1e-3;
 const aperture=pi*(G.aperture*1e-3)**2,top=pi*r*r,covered=top-aperture;
 const u=clamp((G.jacketTravel-s.drive.jacket.position)*1e-3/r,0,1),fs=2*Math.asin(u)/pi,ft=2*(Math.asin(u)+u*Math.sqrt(1-u*u))/pi;
 const Rside=Math.log(ri/r)/(2*pi*G.airK*h)+Math.log(ro/ri)/(2*pi*G.insulationK*h)+1/(G.convection*2*pi*ro*h);
 const Rtop=((G.lidBottom-G.blockBottom-G.blockH)*1e-3/G.airK+G.lidThickness*1e-3/G.insulationK+1/G.convection)/covered;
 const support=3*G.supportK*pi*(G.supportR*1e-3)**2/(G.supportLength*1e-3);
 const holes=pi*((G.heaterBoreR*1e-3)**2+(G.probeBoreR*1e-3)**2);
 const loss=Array(8).fill(0),rad=(A,T)=>p.emissivity*G.sigma*A*((T+273.15)**4-(s.ambient+273.15)**4);
 for(const c of blockGrid.cells) {
  const T=B[c.index],delta=T-s.ambient;
  if(c.j===1) {
   const exposed=fs*2*pi*r*blockGrid.dz;
   loss[c.index]+=((1-fs)/Rside/4+G.convection*exposed)*delta+rad(exposed,T);
  }
  if(c.z===3) {
   const opening=c.j===0?aperture-holes:0,cover=c.area-(c.j===0?aperture:0),exposed=opening+ft*cover;
   loss[c.index]+=((1-ft)/Rtop*cover/covered+5*exposed)*delta+rad(exposed,T);
  }
  // The three 3-mm support patches straddle the r=24.04 mm grid interface.
  if(c.z===0)loss[c.index]+=support*.5*delta;
 }
 return loss;
}
export function finiteElectricalRates(s,p,T,contacts=finiteContacts(s)) {
 const powers=Array(16).fill(0),B=T.slice(0,8),H=T[8];
 for(const e of blockGrid.edges)exchange(powers,e.a,e.b,p.thermalConductivity*e.shape,T);
 for(const c of contacts.heater)exchange(powers,8,c.i,2*pi*G.heaterR*1e-3*c.length*G.heaterContact,T);
 for(let i=0;i<probeSegments.length;i++) {
  for(const c of contacts.probe[i])exchange(powers,9+i,c.i,2*pi*G.probeR*1e-3*c.length*G.probeContact,T);
  if(i>0) {
   const a=probeSegments[i-1],b=probeSegments[i],distance=(b.lo+b.hi-a.lo-a.hi)/2;
   exchange(powers,8+i,9+i,G.probeStemK*pi*(G.probeR*1e-3)**2*G.probeWallFraction/distance,T);
  }
 }
 const R=p.resistance20*(1+G.resistanceAlpha*(H-20)),I=s.outputOn&&!s.cutout?s.voltageSet/(R+G.leadOhm):0;
 const power=I*I*R,lead=I*I*G.leadOhm;powers[8]+=power;
 const blockLoss=finiteBlockLoss(s,p,B);let loss=blockLoss.reduce((a,b)=>a+b,0);
 for(let i=0;i<8;i++)powers[i]-=blockLoss[i];
 const exposedLoss=(temp,area,lead)=> (7*area+lead)*(temp-s.ambient)+.25*G.sigma*area*((temp+273.15)**4-(s.ambient+273.15)**4);
 const hLoss=exposedLoss(H,2*pi*G.heaterR*1e-3*contacts.heaterOutside,.004);powers[8]-=hLoss;loss+=hLoss;
 for(let i=0;i<probeSegments.length;i++) {
  const q=exposedLoss(T[9+i],2*pi*G.probeR*1e-3*contacts.probeOutside[i],i===6?.001:0);powers[9+i]-=q;loss+=q;
 }
 const capacities=[...blockGrid.cells.map(c=>p.mass*p.specificHeat*c.fraction),G.heaterCapacity,...probeSegments.map(c=>c.capacity)];
 return {d:[...powers.map((q,i)=>q/capacities[i]),(T[9]-T[16])/G.indicationTau],power,loss,lead};
}
export function finiteStoredEnergy(s,p) {
 return p.mass*p.specificHeat*s.blockCells.reduce((a,T,i)=>a+blockGrid.cells[i].fraction*(T-s.ambient),0)
  +G.heaterCapacity*(s.heaterTemperature-s.ambient)+s.probeCells.reduce((a,T,i)=>a+probeSegments[i].capacity*(T-s.ambient),0);
}
const approach=(x,target,v,dt)=>x+Math.sign(target-x)*Math.min(Math.abs(target-x),v*dt);
export function finiteElectricalStep(s,p,seconds,maxStep) {
 const minC=Math.min(...blockGrid.cells.map(c=>p.mass*p.specificHeat*c.fraction));
 const maxG=Math.max(...blockGrid.cells.map(c=>blockGrid.edges.filter(e=>e.a===c.index||e.b===c.index).reduce((a,e)=>a+p.thermalConductivity*e.shape,0)));
 const n=Math.max(1,Math.ceil(seconds/Math.min(maxStep,.3*minC/Math.max(1,maxG)))),dt=seconds/n;
 const speed={heater:G.heaterSpeed,probe:G.probeSpeed,jacket:G.jacketSpeed};
 for(let step=0;step<n;step++) {
  const start=Object.fromEntries(Object.entries(s.drive).map(([id,d])=>[id,d.position]));
  for(const [id,d]of Object.entries(s.drive))d.position=approach(start[id],d.target,speed[id],dt/2);
  const contact=finiteContacts(s),T=[...s.blockCells,s.heaterTemperature,...s.probeCells,s.indicatedTemperature];
  const a=finiteElectricalRates(s,p,T,contact),b=finiteElectricalRates(s,p,T.map((v,i)=>v+dt*a.d[i]/2),contact),c=finiteElectricalRates(s,p,T.map((v,i)=>v+dt*b.d[i]/2),contact),d=finiteElectricalRates(s,p,T.map((v,i)=>v+dt*c.d[i]),contact);
  const out=T.map((v,i)=>v+dt*(a.d[i]+2*b.d[i]+2*c.d[i]+d.d[i])/6);
  s.blockCells=out.slice(0,8);s.heaterTemperature=out[8];s.probeCells=out.slice(9,16);s.indicatedTemperature=out[16];s.probeTemperature=out[9];
  for(const [key,field]of [['inputEnergy','power'],['lostEnergy','loss'],['leadEnergy','lead']])s[key]+=dt*(a[field]+2*b[field]+2*c[field]+d[field])/6;
  for(const [id,d]of Object.entries(s.drive))d.position=approach(start[id],d.target,speed[id],dt);
  s.time+=dt;if(s.clockRunning)s.clockElapsed+=dt;if(s.outputOn&&!s.cutout)s.heatingElapsed+=dt;
  if(s.heaterTemperature>=110){s.cutout=true;s.outputOn=false;}
  s.balanceIndication+=(p.mass-s.balanceIndication)*(1-Math.exp(-dt/.3));
 }
 s.blockTemperature=s.blockCells.reduce((a,T,i)=>a+T*blockGrid.cells[i].fraction,0);
}
