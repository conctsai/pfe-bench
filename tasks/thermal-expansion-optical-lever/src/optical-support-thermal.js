// Dynamic support of the existing end-sink-array only. No RNG or grading.
import {thermalNetwork,stepNetwork,networkEnergy} from './thermal-network.js';
import {SUPPORT_MATERIAL as M,supportStrain} from './support-material.js';
import {arrayLayout,arrayDuctRoutes,roundedRoute} from './optical-array-geometry.js';
import {arrayMeanC} from './optical-array-physics.js';
const pi=Math.PI,cv=M.densityKgPerM3*M.heatCapacityJPerKgK;
const interpolate=(a,b,u)=>a.map((x,i)=>x+(b[i]-x)*u);
const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const sum=a=>a.reduce((s,x)=>s+x,0);

export function makeSupportedArrayModel(base,b,options={}) {
 const n=thermalNetwork(),p=arrayLayout(base.L0mm,b,1000),Ta=base.ambientC;
 const stepMm=options.supportStepMm??20,plateRefinement=options.plateRefinement??1;
 const out={...base,base,network:n,layout:p,stepMm,plateRefinement,members:{},groups:{},options};
 const ids={};out.ids=ids;
 function node(name,C,pos,loss=0,group='structure') {
  const i=n.node(name,C,pos,loss);(out.groups[group]??=[]).push(i);return i;
 }
 function chain(name,a,z,area,perimeter,step=stepMm,material=M,h=4) {
  const length=distance(a,z),count=Math.max(1,Math.ceil(length/step)),dx=length/count;
  const nodes=[],lengths=Array(count).fill(dx),rhoCp=material.densityKgPerM3*material.heatCapacityJPerKgK;
  for(let i=0;i<count;i++) {
   nodes.push(node(name+':'+i,rhoCp*area*dx*.001,interpolate(a,z,(i+.5)/count),h*perimeter*dx*.001));
   if(i)n.link(nodes[i-1],nodes[i],material.conductivityWPerMK*area/(dx*.001),name+':axial');
  }
  const c={name,nodes,lengths,a,z,area,perimeter,k:material.conductivityWPerMK,
   endG:2*material.conductivityWPerMK*area/(dx*.001),length};
  out.members[name]=c;return c;
 }
 function cone(name,a,z,contactRadius) {
  const length=distance(a,z),count=Math.max(1,Math.ceil(length/Math.min(stepMm,2))),dx=length*.001/count,R=.0017,nodes=[];
  for(let i=0;i<count;i++) {
   const r0=R*i/count,r1=R*(i+1)/count;
   const volume=pi*(r0*r0+r0*r1+r1*r1)*dx/3;
   const surface=pi*(r0+r1)*Math.hypot(dx,r1-r0);
   nodes.push(node(name+':'+i,cv*volume,interpolate(a,z,(i+.5)/count),4*surface));
   if(i)n.link(nodes[i-1],nodes[i],M.conductivityWPerMK*pi*r0*r0/dx,name+':axial');
  }
  const c={name,nodes,lengths:Array(count).fill(length/count),a,z,length,k:M.conductivityWPerMK,
   area:pi*R*R/3,bottomG:2*M.conductivityWPerMK*contactRadius,topG:2*M.conductivityWPerMK*pi*R*R/dx};
  out.members[name]=c;return c;
 }
 const endG=(c,end)=>c[end+'G']??c.endG;
 const connect=(a,which,b,other,contact=Infinity)=>n.link(a.nodes[which==='top'?a.nodes.length-1:0],
  b.nodes[other==='top'?b.nodes.length-1:0],1/(1/endG(a,which)+1/endG(b,other)+1/contact),'member joint');
 ids.jacket=node('original jacket',base.p.jacketCapacityJPerK,[p.rodX,100,50+base.L0mm/2],base.p.jacketLossWPerK,'jacket');
 n.heaterIndex=ids.jacket;
 ids.sink=node('original finite sink',base.p.sinkCapacityJPerK,p.sink,base.p.sinkAirWPerK,'sink');
 ids.rod=base.nodes.map((x,i)=>node('rod:'+x,base.capacity[i],[p.rodX,100,50+x],
  base.ambientG[i]-(i===0?base.seatG:0),'rod'));
 for(let i=0;i<ids.rod.length;i++) {
  n.link(ids.jacket,ids.rod[i],base.jacketG[i],'jacket to rod');
  if(i)n.link(ids.rod[i-1],ids.rod[i],base.axialG[i-1],'rod axial');
 }
 // The real collar is a finite copper node, with a thin brazed rod bond.
 // Both original 2 W/K braid joints and the 40 mm braid remain in series.
 const collarVolume=pi*(9**2-5**2)*3*1e-9;
 ids.collar=node('copper anchor collar',3.45e6*collarVolume,[p.rodX,100,50],4*(2*pi*.009*.003),'collar');
 const bondG=55*(2*pi*.005*.003)/.00005;
 n.link(ids.rod[0],ids.collar,bondG,'rod to collar braze');
 n.link(ids.collar,ids.sink,base.linkG,'collar braid sink');
 ids.probes=base.sensorNodes.map((rodNode,k)=>{
  const i=node('probe:'+k,base.p.probeCapacityJPerK,[p.rodX,95,50+base.sensorPositionsMm[k]],base.p.probeAmbientWPerK,'probes');
  n.link(i,k===0?ids.collar:ids.rod[rodNode],base.p.probeContactWPerK,'probe contact');return i;
 });
 // Full finite platen: 2-D in-plane FV, uniform through its 28 mm thickness.
 // Thickness Bi=h*t/(2k)<.05; no whole-platen isothermal assumption.
 function refine(edges) {
  return edges.flatMap((a,i)=>i===edges.length-1?[a]:Array.from({length:plateRefinement},(_,j)=>a+(edges[i+1]-a)*j/plateRefinement));
 }
 const ex=refine([p.datumLeftX,p.rodX-18,p.rodX+18,-440,-420,-400,-360,-280,-160,0,200,400,600,820]);
 const ey=refine([-160,32.5,77.5,122.5,167.5,240]);
 const xc=ex.slice(1).map((v,i)=>(v+ex[i])/2),yc=ey.slice(1).map((v,i)=>(v+ey[i])/2),plate=[];
 for(let j=0;j<yc.length;j++)for(let i=0;i<xc.length;i++) {
  const dx=(ex[i+1]-ex[i])*.001,dy=(ey[j+1]-ey[j])*.001;
  const exposed=4*.028*((i===0||i===xc.length-1?dy:0)+(j===0||j===yc.length-1?dx:0));
  plate.push(node('platen:'+i+','+j,cv*dx*dy*.028,[xc[i],yc[j],14],5*dx*dy+exposed,'platen'));
  if(i)n.link(plate.at(-1),plate[plate.length-2],M.conductivityWPerMK*.028*dy/((xc[i]-xc[i-1])*.001),'platen x');
  if(j)n.link(plate.at(-1),plate[(j-1)*xc.length+i],M.conductivityWPerMK*.028*dx/((yc[j]-yc[j-1])*.001),'platen y');
 }
 function bracket(values,x) {
  if(x<=values[0])return [[0,1]];if(x>=values.at(-1))return [[values.length-1,1]];
  let i=0;while(values[i+1]<x)i++;const u=(x-values[i])/(values[i+1]-values[i]);return [[i,1-u],[i+1,u]];
 }
 out.platen={ex,ey,xc,yc,nodes:plate,width:xc.length,height:yc.length};
 out.plateWeights=(x,y)=>{
  const bx=bracket(xc,x),by=bracket(yc,y);
  if(bx.length===1||by.length===1)return bx.flatMap(([i,wi])=>by.map(([j,wj])=>[plate[j*xc.length+i],wi*wj]));
  const i=bx[0][0],j=by[0][0],u=bx[1][1],v=by[1][1],at=(a,b,w)=>[plate[b*xc.length+a],w];
  return u+v<=1?[at(i,j,1-u-v),at(i+1,j,u),at(i,j+1,v)]
   :[at(i+1,j+1,u+v-1),at(i,j+1,1-u),at(i+1,j,1-v)];
 };
 function plateLink(member,x,y) {
  // Circular-equivalent contact spreading into the finite thin platen.
  // This subcell resistance does NOT impose an ambient boundary or duplicate
  // platen capacity. Its finite-thickness approximation is bounded in tests.
  const radius=Math.sqrt(member.area/pi),spreadingR=1/(4*M.conductivityWPerMK*radius);
  const jointR=1/(5000*member.area);
  for(const [i,w] of out.plateWeights(x,y))n.link(member.nodes[0],i,w/(1/member.endG+spreadingR+jointR),'local platen contact');
 }
 // Three real seat pins; independent bottom connections, not imposed equal T.
 out.pins=[0,2*pi/3,4*pi/3].map((angle,i)=>{
  const x=p.rodX+13*Math.cos(angle),y=100+13*Math.sin(angle);
  const c=chain('seat pin '+i,[x,y,28],[x,y,48],pi*.001**2,2*pi*.001,Math.min(stepMm,5));
  plateLink(c,x,y);return c;
 });
 // Radial refinement of the small annular seat prevents an unjustified
 // isothermal ring around its hot inner collar. Axial warping is bounded.
 const ringCells=options.ringCells??3,ring=[],ringAreas=[];
 for(let i=0;i<ringCells;i++) {
  const r0=.009+i*.009/ringCells,r1=r0+.009/ringCells,r=(r0+r1)/2,A=pi*(r1*r1-r0*r0);
  const outerLoss=i===ringCells-1?1/(Math.log(r1/r)/(2*pi*M.conductivityWPerMK*.002)+1/(4*2*pi*r1*.002)):0;
  ringAreas.push(A);ring.push(node('seat annulus:'+i,cv*A*.002,[p.rodX+r*1000,100,49],8*A+outerLoss));
  if(i) {
   const previous=r-.009/ringCells;
   n.link(ring[i-1],ring[i],2*pi*M.conductivityWPerMK*.002/Math.log(r/previous),'seat radial');
  }
 }
 const firstR=.009+.0045/ringCells;
 const innerHalfR=Math.log(firstR/.009)/(2*pi*M.conductivityWPerMK*.002);
 n.link(ids.collar,ring[0],1/(innerHalfR+.00005/(.25*2*pi*.009*.002)),'collar seat contact');
 const radialCentres=ring.map(i=>(n.positions[i][0]-p.rodX)*.001);
 for(const c of out.pins)for(const [i,w] of bracket(radialCentres,.013))
  n.link(c.nodes.at(-1),ring[i],w/(1/c.endG+1/.025),'pin ring contact');
 out.seatRing={nodes:ring,areas:ringAreas,heightMm:2};
 // Independent rear paths, including 12 mm local mounts and 3 mm bearings.
 out.posts=[-45,45].map((dy,j)=>{
  const mount=chain('rear mount '+j,[-430,100+dy,28],[-430,100+dy,40],.020*.010,2*(.020+.010),Math.min(stepMm,4));
  plateLink(mount,-430,100+dy);
  const post=chain('rear post '+j,[-430,100+dy,40],[-430,100+dy,p.pivotZ-3],pi*.0045**2,2*pi*.0045);
  const bearing=chain('rear bearing '+j,[-430,100+dy,p.pivotZ-3],[-430,100+dy,p.pivotZ],pi*.006**2,2*pi*.006,Math.min(stepMm,1.5));
  connect(mount,'top',post,'bottom');connect(post,'top',bearing,'bottom');return {mount,post,bearing};
 });
 // Actual inner and outer guard skin states, with axial metal conduction.
 const metal={conductivityWPerMK:205,densityKgPerM3:2700,heatCapacityJPerKgK:900};
 const lo=90,hi=50+base.L0mm-40;
 out.guards=[.032,.034].map((r,j)=>chain('guard '+j,[p.rodX,100,lo],[p.rodX,100,hi],
  pi*(r*r-(r-.00015)**2),2*pi*r,stepMm,metal,j?8:0));
 const gInsPerM=2*pi*.030/Math.log(.0295/.011),gGap1PerM=2*pi*.029/Math.log(.03185/.030);
 const gGap2PerM=2*pi*.029/Math.log(.03385/.032);
 for(let i=0;i<out.guards[0].nodes.length;i++) {
  const dx=out.guards[0].lengths[i]*.001;
  n.link(ids.jacket,out.guards[0].nodes[i],dx/(1/gInsPerM+1/gGap1PerM),'jacket insulation guard');
  n.link(out.guards[0].nodes[i],out.guards[1].nodes[i],dx*(gGap2PerM+.035*7*2*pi*.032),'guard gap');
 }
 for(const side of out.posts)for(let j=0;j<side.post.nodes.length;j++) {
  const id=side.post.nodes[j],z=n.positions[id][2],len=side.post.lengths[j];
  const centre=Math.hypot(b,45)*.001,gap=centre-.034-.0045,F=Math.asin(.034/centre)/pi;
  const conductancePerM=.029/gap*.009+.04*7*F*2*pi*.0045;
  for(let k=0;k<out.guards[1].nodes.length;k++) {
   const other=out.guards[1].nodes[k],gz=n.positions[other][2],gl=out.guards[1].lengths[k];
   const overlap=Math.max(0,Math.min(z+len/2,gz+gl/2)-Math.max(z-len/2,gz-gl/2));
   n.link(id,other,conductancePerM*overlap*.001,'local guard post exchange');
  }
 }
 // Duct skins: uniform gas/ambient forcing, metal radial Bi << .01. Split
 // into 4 axial cells each; varying view factors to the two posts are kept.
 const routes=arrayDuctRoutes(p);
 out.ducts=[];
 for(let j=0;j<2;j++) {
  const path=roundedRoute(routes[j],10),length=path.getLength()*.001;
  const nodes=[],count=options.ductCells??4;
  const pointAt=u=>path.getPointAt(u).toArray();
  for(let k=0;k<count;k++) {
   const skinArea=pi*(.010**2-.0097**2),dx=length/count,pos=pointAt((k+.5)/count);
   const id=node('duct '+j+':'+k,2700*900*skinArea*dx,pos,8*2*pi*.010*dx);
   nodes.push(id);n.link(id,ids.jacket,2*pi*.030/Math.log(.010/.007)*dx,'jacket duct insulation');
   if(k)n.link(nodes[k-1],id,205*skinArea/dx,'duct skin axial');
  }
  out.ducts.push({nodes,lengthM:length});
  for(const side of out.posts)for(let k=0;k<side.post.nodes.length;k++)for(const other of nodes) {
   const id=side.post.nodes[k],r=distance(n.positions[id],n.positions[other])*.001;
   const area=2*pi*.0045*side.post.lengths[k]*.001;
   const F=2*.010*(length/count)/(4*pi*r*r);
   n.link(id,other,.08*7*F*area,'duct post radiation');
  }
 }
 // Rear hood is physically asymmetric: it warms the back and front posts
 // through DIFFERENT distances. They never share an enforced temperature.
 ids.hood=node('rear plume hood',2700*900*(35*35+35*13+2*.3*35*13)*1e-9,[p.rodX-17,146,hi-4],8*.0035);
 n.link(ids.hood,out.guards[1].nodes.at(-1),205*.0000006/.015,'hood bracket');
 for(const side of out.posts)for(let k=0;k<side.post.nodes.length;k++) {
  const id=side.post.nodes[k],r=distance(n.positions[id],n.positions[ids.hood])*.001;
  const F=Math.min(.4,.001225/(4*pi*r*r));
  n.link(id,ids.hood,.04*7*F*(2*pi*.0045*side.post.lengths[k]*.001),'hood post radiation');
 }
 // Relevant head heat paths. Slender truss segments are separate thermal
 // cells. Their tiny INTERNAL geometric strain is a declared rigid-member
 // residual bound, not an unreported thermal clamp or a temperature setter.
 const frontPin=chain('front foot thermal break',[p.rodX,100,p.pivotZ],[p.rodX,100,p.pivotZ+4],pi*.0001**2,2*pi*.0001,1);
 n.link(ids.rod.at(-1),frontPin.nodes[0],1/(1/frontPin.endG+1/.020),'free contact thermal path');
 const frontCone=cone('front head',[p.rodX,100,p.pivotZ+4],[p.rodX,100,p.pivotZ+6],.0001);
 connect(frontPin,'top',frontCone,'bottom');
 out.heads=[];
 for(let j=0;j<2;j++) {
  const y=100+(j?45:-45),knife=cone('rear knife '+j,[-430,y,p.pivotZ],[-430,y,p.pivotZ+6],.00008);
  connect(out.posts[j].bearing,'top',knife,'bottom');
  const arm=chain('lever arm '+j,[p.rodX,100,p.pivotZ+6],[-430,y,p.pivotZ+6],pi*.0014**2,2*pi*.0014);
  connect(frontCone,'top',arm,'bottom');connect(arm,'top',knife,'top');
  const riser=chain('lever riser '+j,[-430,y,p.pivotZ+6],[-430,y,p.pivotZ+18],pi*.0014**2,2*pi*.0014,Math.min(stepMm,6));
  connect(knife,'top',riser,'bottom');out.heads.push({cone:knife,arm,riser});
 }
 const bar=chain('lever crossbar',[-430,55,p.pivotZ+18],[-430,145,p.pivotZ+18],pi*.0014**2,2*pi*.0014);
 connect(out.heads[0].riser,'top',bar,'bottom');connect(out.heads[1].riser,'top',bar,'top');
 ids.carrier=node('mirror carrier',cv*(1.3*36*32+.8*32*28)*1e-9,[-431,100,p.pivotZ],4*.0043);
 n.link(ids.carrier,bar.nodes[Math.floor(bar.nodes.length/2)],1.46*.0013*.036/.018,'mirror hanger');
 return out;
}

export function supportedArrayState(m,initial) {
 const T=Float64Array.from(m.network.capacity,()=>m.ambientC);
 T[m.ids.jacket]=initial.bathC;T[m.ids.sink]=initial.sinkC;
 m.ids.rod.forEach((id,i)=>T[id]=initial.rod[i]);m.ids.probes.forEach((id,i)=>T[id]=initial.probes[i]);
 return unpack(m,{T,electricalJ:0,ambientJ:0});
}
function unpack(m,y) {
 return {...y,bathC:y.T[m.ids.jacket],sinkC:y.T[m.ids.sink],
  rod:Float64Array.from(m.ids.rod,i=>y.T[i]),probes:Float64Array.from(m.ids.probes,i=>y.T[i])};
}
export function supportedArrayEnergy(m,y) {return networkEnergy(m.network,y.T,m.ambientC);}
export function advanceSupportedArray(m,y,c,seconds) {
 const steps=Math.ceil(seconds/m.p.maxStepS);if(!steps)return y;
 const h=seconds/steps;let T=y.T,electricalJ=y.electricalJ,ambientJ=y.ambientJ;
 for(let i=0;i<steps;i++) {
  const fast=m.ids.probes.some((id,k)=>Math.abs(T[id]-T[k===0?m.ids.collar:m.ids.rod[m.sensorNodes[k]]])>1);
  const sub=fast?64:1;
  for(let j=0;j<sub;j++){const a=stepNetwork(m.network,T,c,h/sub,m.ambientC);T=a.T;electricalJ+=h/sub*a.power;ambientJ+=h/sub*a.loss;}
 }
 return unpack(m,{T,electricalJ,ambientJ});
}
export function memberExtension(m,y,member) {return member.nodes.reduce((s,id,i)=>s+member.lengths[i]*supportStrain(y.T[id],m.ambientC),0);}
export function plateRise(m,y,x,z) {return 28*m.plateWeights(x,z).reduce((s,[id,w])=>s+w*supportStrain(y.T[id],m.ambientC),0);}
export function supportedDiagnostics(m,y) {
 const structure=Object.entries(m.groups).filter(([name])=>!['rod','probes','jacket','sink'].includes(name)).flatMap(([,ids])=>ids);
 return {dynamicSupport:true,furnaceC:y.bathC,rodC:arrayMeanC(m,y),sinkC:y.sinkC,sensorC:Array.from(y.probes),
  fieldMm:[...m.nodes],fieldC:Array.from(y.rod),electricalJ:y.electricalJ,ambientJ:y.ambientJ,storedEnergyJ:supportedArrayEnergy(m,y),
  capacitiesJPerK:{rod:sum(m.capacity),jacket:m.p.jacketCapacityJPerK,sink:m.p.sinkCapacityJPerK,probe:m.p.probeCapacityJPerK,
   added:m.network.capacity.reduce((s,C,i)=>s+(![m.ids.jacket,m.ids.sink,...m.ids.rod,...m.ids.probes].includes(i)?C:0),0)},
  supportTemperatures:structure.map(i=>({name:m.network.names[i],temperatureC:y.T[i]})),
  allTemperatures:Array.from(y.T),memberExtensionsMm:Object.fromEntries(Object.entries(m.members).map(([name,c])=>[name,memberExtension(m,y,c)])),
  guardC:m.guards.map(c=>c.nodes.map(i=>y.T[i])),platenC:m.platen.nodes.map(i=>y.T[i]),
  constitutiveConvention:'prescribed cumulative strain; single-valued heating/cooling teaching law',
  omittedReservoirs:'room/bench bath and remote optical station; not calorimetric support nodes'};
}
