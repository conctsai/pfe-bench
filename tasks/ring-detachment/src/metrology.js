import {G,form,gaugeSeat} from './geometry.js';

// The carrier is a physical rigid suspension, not a second specimen. Units: mm.
export function transformPoint(p,position,rotation=[0,0,0]) {
 const [x,y,z]=rotation.map(a=>a*Math.PI/180);
 const a=[p[0],p[1]*Math.cos(x)-p[2]*Math.sin(x),p[1]*Math.sin(x)+p[2]*Math.cos(x)];
 const b=[a[0]*Math.cos(y)+a[2]*Math.sin(y),a[1],-a[0]*Math.sin(y)+a[2]*Math.cos(y)];
 return [position[0]+b[0]*Math.cos(z)-b[1]*Math.sin(z),
  position[1]+b[0]*Math.sin(z)+b[1]*Math.cos(z),position[2]+b[2]];
}
export function suspensionLines(f) {
 return Array.from({length:6},(_,i)=>{
  const a=(i+.5)*Math.PI/3;
  return [[f.radius*Math.cos(a),f.radius*Math.sin(a),0],[0,0,32]];
 });
}
export function carrierSamples(f) {
 const points=[];
 // Tube/capsule radii are the actual rendered radii, not collision padding.
 for(let i=0;i<512;i++) {
  const a=2*Math.PI*i/512;points.push({p:[f.radius*Math.cos(a),f.radius*Math.sin(a),0],r:f.wireRadius});
 }
 for(const [a,b] of [...suspensionLines(f),[[0,0,32],[0,0,G.carrier.capZ]]]) {
  const n=Math.ceil(Math.hypot(...a.map((x,i)=>x-b[i]))/.3), r=a[2]===32?G.carrier.stemRadius:.035;
  for(let i=0;i<=n;i++)points.push({p:a.map((x,j)=>x+(b[j]-x)*i/n),r});
 }
 for(const z of [31.65,32.35,50,51.5,53]) {
  const radius=z<40?2.1:G.carrier.capRadius;
  for(let r=0;r<=radius+.001;r+=radius/3)for(let i=0;i<64;i++) {
   const a=i*Math.PI/32;points.push({p:[r*Math.cos(a),r*Math.sin(a),z],r:0});
  }
 }
 return points;
}
const solid=(size,pos)=>({size,pos});
export const forkGuideVertices=[[-4.5,-9],[-.55,-.3],[-.55,4],[-4.5,4]];
export function forkGuideOverlap(q,r,p,top) {
 for(const sign of [-1,1]) {
  const x=(q[0]-p[0])*sign,y=q[1]-p[1],v=forkGuideVertices;
  let pos=false,neg=false,min2=Infinity;
  for(let i=0;i<v.length;i++) {
   const a=v[i],b=v[(i+1)%v.length],dx=b[0]-a[0],dy=b[1]-a[1];
   const cross=dx*(y-a[1])-dy*(x-a[0]);pos ||= cross>1e-9;neg ||= cross< -1e-9;
   const t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy)));
   min2=Math.min(min2,(x-a[0]-t*dx)**2+(y-a[1]-t*dy)**2);
  }
  const inside=!(pos&&neg),dz=Math.max(top-.35-q[2],q[2]-top,0);
  if((inside?0:min2)+dz*dz<(r-1e-7)**2&&r>0)return true;
  if(inside&&q[2]>top-.35+1e-7&&q[2]<top-1e-7)return true;
 }
 return false;
}
export function forkSolids(p,seatTop) {
 return [solid([3.5,18,1],[p[0]-6.25,p[1],seatTop-.5]),
  solid([3.5,18,1],[p[0]+6.25,p[1],seatTop-.5]),
  solid([9,8.5,1],[p[0],p[1]+8.25,seatTop-.5])];
}
export function fixedSolids(state,forceSeatTop) {
 const f=form(state),p=gaugeSeat(state),[rx,ry,rz]=f.ring;
 const a=[solid(f.baseSize,f.base),solid([58,54,50],[rx,ry,f.head[2]-21]),
  solid(G.gauge.body,[p[0],G.gauge.bodyY,G.gauge.bodyZ]),
  solid([162,116,12],[p[0],p[1]+5,8]),
  solid([16,22,rz+53],[p[0],p[1]+68,(rz+53)/2+14]),
  solid([18,53,8],[p[0],p[1]+41,rz+58]),
  solid([18,8,8],[p[0],p[1]+13,rz+53.5]),
  solid([112,32,12],[p[0],p[1],rz-33]),
  solid([18,20,6],[p[0]-40+state.gauge.travelMm,p[1],rz-24]),
  ...forkSolids(p,rz+G.gauge.seatHeight),...forkSolids(f.ring,forceSeatTop)];
 for(const dx of [-49,49])a.push(solid([8,8,rz-47],[p[0]+dx,p[1]+10,(rz-47)/2+14]));
 if(state.variant==='bench')a.push(solid(f.meterSize,f.meter),
  solid([28,32,272],[rx+88,ry+54,166]),solid([145,49,18],[rx+39,ry+24,298]));
 else {
  for(const dx of [-67,67])a.push(solid([16,27,225],[rx+dx,ry+42,185]));
  a.push(solid([162,54,18],[rx,ry+30,302]));
 }
 return a;
}
export function pointBoxOverlap(p,r,b) {
 let distance2=0,inside=true;
 for(let i=0;i<3;i++) {
  const d=Math.abs(p[i]-b.pos[i])-b.size[i]/2;
  if(d>=-1e-7)inside=false;
  distance2+=Math.max(0,d)**2;
 }
 return inside || (r>0 && distance2<(r-1e-7)**2);
}
export function carrierCollision(state,position,rotation,forceSeatTop,samples) {
 const f=form(state),p=gaugeSeat(state),waterZ=f.ring[2]-state.stageMm;
 const lens=[p[0]-40+state.gauge.travelMm,p[1],p[2]-15];
 const corners=[];
 for(const x of [-f.radius-f.wireRadius,f.radius+f.wireRadius])for(const y of [-f.radius-f.wireRadius,f.radius+f.wireRadius])for(const z of [-f.wireRadius,53])
  corners.push(transformPoint([x,y,z],position,rotation));
 const lo=[0,1,2].map(i=>Math.min(...corners.map(p=>p[i]))),hi=[0,1,2].map(i=>Math.max(...corners.map(p=>p[i])));
 const touches=b=>b.pos.every((x,i)=>hi[i]>=x-b.size[i]/2&&lo[i]<=x+b.size[i]/2);
 const solids=fixedSolids(state,forceSeatTop).filter(touches);
 const cupNear=touches(solid([2*f.cupRadius+1,2*f.cupRadius+1,f.cupDepth+2],[f.ring[0],f.ring[1],waterZ+6-f.cupDepth/2]));
 const lensNear=touches(solid([15,15,16.25],[lens[0],lens[1],lens[2]+.125]));
 const forks=[[p,p[2]+G.gauge.seatHeight],[f.ring,forceSeatTop]].filter(([p,z])=>touches(solid([10,14,.35],[p[0],p[1]-2.5,z-.175])));
 const limits=lo[0]<140||hi[0]>1060||lo[1]<-218||hi[1]>265||lo[2]<0||hi[2]>380;
 if(!solids.length&&!cupNear&&!lensNear&&!forks.length&&!limits)return false;
 for(const s of samples) {
  const q=transformPoint(s.p,position,rotation),r=s.r;
  if(q[0]-r<140 || q[0]+r>1060 || q[1]-r< -218 || q[1]+r>265 || q[2]-r<0 || q[2]+r>380)return true;
  if(solids.some(b=>pointBoxOverlap(q,r,b))||forks.some(([p,z])=>forkGuideOverlap(q,r,p,z)))return true;
  // Bath wall and liquid volume: a carried dry ring cannot be swept through them.
  const radial=Math.hypot(q[0]-f.ring[0],q[1]-f.ring[1]);
  if(q[2]-r<waterZ && q[2]+r>waterZ-f.cupDepth+5 && radial-r<f.cupRadius)return true;
  if(q[2]-r<waterZ+6.5 && q[2]+r>waterZ-f.cupDepth+5 &&
   radial+r>f.cupRadius-2.3 && radial-r<f.cupRadius+.25)return true;
  // Inverted objective: its top is 7 mm below the seated ring, never a contact probe.
  const lensR=Math.hypot(q[0]-lens[0],q[1]-lens[1]);
  if(q[2]-r<lens[2]+8 && q[2]+r>lens[2]-8 && lensR<7.5+r)return true;
  if(q[2]-r<lens[2]+8.225 && q[2]+r>lens[2]+7.975 && lensR<6.5+r)return true;
 }
 return false;
}

// Orthographic telecentric projection, measured by the moving objective below the ring.
// This is a forward optical silhouette. It is not an edge finder or a dimension output.
export function drawOpticalField(c,state) {
 const f=form(state),g=G.gauge,N=g.pixels,seat=gaugeSeat(state);
 const field=state.gauge.high?g.highField:g.lowField,scale=N/field;
 c.fillStyle='#e9eedf';c.fillRect(0,0,N,N);
 if(state.carrier.seat!=='gauge')return;
 const centre=[seat[0]-40+state.gauge.travelMm,seat[1]];
 const xy=p=>[(p[0]-centre[0])*scale+N/2,N/2-(p[1]-centre[1])*scale];
 const pos=state.carrier.position,rot=state.carrier.rotation;
 const C=xy(pos);
 // Seated carrier is upright; yaw rotates only the actual suspension spokes.
 c.fillStyle='#253239';c.beginPath();
 c.arc(C[0],C[1],(f.radius+f.wireRadius)*scale,0,2*Math.PI);
 c.arc(C[0],C[1],(f.radius-f.wireRadius)*scale,0,2*Math.PI,true);c.fill('evenodd');
 c.strokeStyle='#253239';c.lineWidth=.07*scale;c.lineCap='round';
 for(const [a,b] of suspensionLines(f)) {
  const A=xy(transformPoint(a,pos,rot)),B=xy(transformPoint(b,pos,rot));
  c.beginPath();c.moveTo(...A);c.lineTo(...B);c.stroke();
 }
 // The hub is genuinely in the optical path; it is not mistaken for thin wire.
 c.beginPath();c.arc(C[0],C[1],G.carrier.capRadius*scale,0,2*Math.PI);c.fill();
}
