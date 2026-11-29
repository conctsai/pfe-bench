// Hand-positioned spring probes. Positions are tip coordinates in mm.
export const PADS=[[-136,129,50],[-72,129,50],[8,129,50],[72,129,50]];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function probeContact(probe){
 let index=-1,best=Infinity;
 PADS.forEach((p,i)=>{const r=Math.hypot(probe.position[0]-p[0],probe.position[1]-p[1]);if(r<best){best=r;index=i;}});
 const gap=probe.position[2]-50;
 const tilt=Math.hypot(probe.pitch??0,probe.roll??0);
 if(best>5.5||gap>1.2||gap<-.6||tilt>25)return {index:null,resistance:Infinity,quality:0};
 // The oxide contact constricts the conducting spot. A lightly touching or
 // edge-seated tip can have substantial input resistance without becoming a wire short.
 const area=clamp(1-(best/5.5)**2,.001,1),compression=clamp((1.2-gap)/1.6,.001,1);
 const quality=area*compression*Math.cos(tilt*Math.PI/180);
 return {index,resistance:.2+30000*(1-quality)**4,quality};
}
const BOXES=[{lo:[-322,-117,5],hi:[-114,43,125]}, {lo:[-46,-140,5],hi:[306,36,161]}, {lo:[-167,76.5,5],hi:[103,187.5,29]},
 {lo:[146,103,2],hi:[262,187,24]}, {lo:[159,132,29.5],hi:[173,146,43]}, {lo:[235,132,29.5],hi:[249,146,43]}];
export function moveProbe(probe,delta,others=[]){
 const start=[...probe.position],distance=Math.hypot(...delta),n=Math.max(1,Math.ceil(distance/2));
 let accepted=start;
 for(let i=1;i<=n;i++){
  const q=start.map((x,k)=>x+delta[k]*i/n);
  if(q[0]<-430||q[0]>430||q[1]<-240||q[1]>320||q[2]<20||q[2]>300)break;
  // Probe body is above the conducting tip; the post-tip overlap is intentional.
  const blocked=BOXES.some(b=>q[0]+10>b.lo[0]&&q[0]-10<b.hi[0]&&q[1]+7>b.lo[1]&&q[1]-7<b.hi[1]&&q[2]+13>b.lo[2]&&q[2]+4<b.hi[2]);
  if(blocked)break;
  if(others.some(p=>Math.abs(q[0]-p.position[0])<20&&Math.abs(q[1]-p.position[1])<16&&Math.abs(q[2]-p.position[2])<12))break;
  if(PADS.some(p=>Math.hypot(q[0]-p[0],q[1]-p[1])<6&&q[2]<49.5))break;
  accepted=q;
 }
 probe.position=accepted;
 return {accepted:[...accepted],travel:Math.hypot(...accepted.map((x,k)=>x-start[k]))};
}
export function contactAudit(probes){
 let penetration=0;
 for(const p of Object.values(probes??{})){
  const q=p.position;
  penetration=Math.max(penetration,20-q[2]);
  for(const b of BOXES){const dx=Math.min(q[0]+10-b.lo[0],b.hi[0]-(q[0]-10)),dy=Math.min(q[1]+7-b.lo[1],b.hi[1]-(q[1]-7)),dz=Math.min(q[2]+13-b.lo[2],b.hi[2]-(q[2]+4));if(dx>0&&dy>0&&dz>0)penetration=Math.max(penetration,Math.min(dx,dy,dz));}
 }
 const list=Object.values(probes??{});
 for(let i=0;i<list.length;i++)for(const b of list.slice(i+1)){
  const a=list[i].position,gaps=[20-Math.abs(a[0]-b.position[0]),16-Math.abs(a[1]-b.position[1]),12-Math.abs(a[2]-b.position[2])];
  if(gaps.every(g=>g>0))penetration=Math.max(penetration,Math.min(...gaps));
 }
 return Math.max(0,penetration);
}
