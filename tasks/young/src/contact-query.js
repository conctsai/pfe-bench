// Exact geometric acceleration for the existing penetration checks.
// No time step, collider, collision group, solver iteration or tolerance changes.
import RAPIER from '../../core/vendor/rapier.mjs';
import {rotateQ,norm} from './physics.js';
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const difference=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sameQ=(a,b)=>a.x===b.x&&a.y===b.y&&a.z===b.z&&a.w===b.w;
const sameP=(a,b)=>a.x===b.x&&a.y===b.y&&a.z===b.z;
const centreDot=(n,p)=>n[0]*p.x+n[1]*p.y+n[2]*p.z;
// Larger than transform roundoff, far smaller than the 0.002 mm contact limit.
// This is an additional conservative SEPARATION guard, not a penetration limit.
const SEPARATION_MARGIN=.0001;
function planesOf(vertices){
 const planes=[];
 // Current hollow-shell sectors have 8 vertices. For large arbitrary hulls
 // use the original EPA query instead of spending time constructing faces.
 if(vertices.length>32)return planes;
 for(let i=0;i<vertices.length;i++)for(let j=i+1;j<vertices.length;j++)for(let k=j+1;k<vertices.length;k++){
  const v=cross(difference(vertices[j],vertices[i]),difference(vertices[k],vertices[i])),length=Math.hypot(...v);if(length<1e-9)continue;
  let n=v.map(x=>x/length);const projections=vertices.map(p=>dot(n,p)),lo=Math.min(...projections),hi=Math.max(...projections),face=projections[i];let h;
  if(hi-face<1e-7)h=hi;else if(face-lo<1e-7){n=n.map(x=>-x);h=-lo;}else continue;
  // h is the maximum over ALL vertices, not an assumed facet-plane value.
  // Thus even a redundant candidate normal remains a valid separating axis.
  if(!planes.some(p=>dot(n,p.n)>1-1e-12&&Math.abs(h-p.h)<1e-7))planes.push({n,h});
 }
 return planes;
}
export function createContactQuery(){
 const cache=new Map(),shapePlanes=new WeakMap(),pairCache=new WeakMap();
 function geometry(sh,q){
  let ext,axis,columns,vertices,planes,lo,hi,type;
  if(sh instanceof RAPIER.Ball){type='ball';ext=[sh.radius,sh.radius,sh.radius];}
  else if(sh instanceof RAPIER.Cylinder){type='cylinder';axis=norm(rotateQ([0,1,0],q));ext=axis.map(x=>Math.abs(x)*sh.halfHeight+Math.sqrt(Math.max(0,1-x*x))*sh.radius);}
  else if(sh instanceof RAPIER.Cuboid){type='box';const h=sh.halfExtents;columns=[[h.x,0,0],[0,h.y,0],[0,0,h.z]].map(v=>rotateQ(v,q));ext=[0,1,2].map(i=>columns.reduce((sum,v)=>sum+Math.abs(v[i]),0));}
  else{
   type='hull';const raw=sh.vertices,local=[];vertices=[];lo=[Infinity,Infinity,Infinity];hi=[-Infinity,-Infinity,-Infinity];
   for(let i=0;i<raw.length;i+=3){const p=[raw[i],raw[i+1],raw[i+2]],v=rotateQ(p,q);local.push(p);vertices.push(v);for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],v[k]);hi[k]=Math.max(hi[k],v[k]);}}
   let localPlanes=shapePlanes.get(sh);if(!localPlanes){localPlanes=planesOf(local);shapePlanes.set(sh,localPlanes);}planes=localPlanes.map(p=>({n:rotateQ(p.n,q),h:p.h}));
  }
  if(ext){lo=ext.map(x=>-x);hi=ext;}
  return {type,lo,hi,axis,columns,vertices,planes};
 }
 function pose(c){
  const p=c.translation(),sh=c.shape,old=cache.get(c),ball=sh instanceof RAPIER.Ball;
  // A sphere's orientation cannot change its support geometry. Its centre is
  // still fetched on every query (including rotation of an off-axis foot).
  const q=ball&&old?.sh===sh?old.q:c.rotation(),sameRotation=old&&old.sh===sh&&(ball||sameQ(old.q,q));
  if(sameRotation&&sameP(old.p,p))return old;
  const g=sameRotation?old.geometry:geometry(sh,q),box=[p.x,p.y,p.z].map((v,i)=>[v+g.lo[i],v+g.hi[i]]),value={p,q,sh,geometry:g,box};cache.set(c,value);return value;
 }
 function minimum(pose,n){
  const {p,sh,geometry:g}=pose,centre=centreDot(n,p);
  if(g.type==='ball')return centre-sh.radius*Math.hypot(...n);
  if(g.type==='cylinder'){const a=dot(n,g.axis);return centre-Math.abs(a)*sh.halfHeight-sh.radius*Math.sqrt(Math.max(0,dot(n,n)-a*a));}
  if(g.type==='box')return centre-g.columns.reduce((sum,v)=>sum+Math.abs(dot(n,v)),0);
  let min=Infinity;for(const v of g.vertices)min=Math.min(min,dot(n,v));return centre+min;
 }
 function hasSeparatingFace(a,b){
  for(const plane of a.geometry.planes??[]){
   if(minimum(b,plane.n)>centreDot(plane.n,a.p)+plane.h+SEPARATION_MARGIN)return true;
  }
  return false;
 }
 function certifiedSeparation(a,b){const ap=pose(a),bp=pose(b);return hasSeparatingFace(ap,bp)||hasSeparatingFace(bp,ap);}
 function bounds(c){return pose(c).box;}
 function penetration(a,b){
  const ap=pose(a),bp=pose(b),ab=ap.box,bb=bp.box;
  const previous=pairCache.get(a)?.get(b);if(previous?.ap===ap&&previous.bp===bp)return previous.depth;
  const bound=Math.min(Math.min(ab[0][1],bb[0][1])-Math.max(ab[0][0],bb[0][0]),Math.min(ab[1][1],bb[1][1])-Math.max(ab[1][0],bb[1][0]),Math.min(ab[2][1],bb[2][1])-Math.max(ab[2][0],bb[2][0]));
  if(bound<=0)return 0;
  // Hollow-guide sectors and their rods often have overlapping AABBs but
  // are separated by the inner facet. Prove that separation geometrically;
  // all remaining pairs use precisely the previous independent EPA query.
  let depth=0;
  if(!hasSeparatingFace(ap,bp)&&!hasSeparatingFace(bp,ap)){const contact=a.contactCollider(b,0);depth=contact?Math.max(0,Math.min(-contact.distance,bound)):0;}
  // Identical geometry poses imply an identical contact query. Check both
  // poses each substep, and invalidate on any translation/rotation/shape edit.
  let peers=pairCache.get(a);if(!peers){peers=new WeakMap();pairCache.set(a,peers);}peers.set(b,{ap,bp,depth});return depth;
 }
 return {bounds,penetration,certifiedSeparation};
}
