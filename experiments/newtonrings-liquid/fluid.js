import {FLUID,volumePerMillimetre,metering,portOpen} from './geometry.js';

const N=240,XS=[-.906179845938664,-.538469310105683,0,.538469310105683,.906179845938664];
const WS=[.236926885056189,.478628670499366,.568888888888889,.478628670499366,.236926885056189];

export function fillProfile(sphere,gap,radius){
 const edges=[],volumes=[0];
 let total=0;
 // x = radius * sin(t) removes the square-root endpoint from the
 // circular aperture. Gauss nodes integrate the spherical gap across y.
 for(let i=0;i<=N;i++)edges.push(radius*Math.sin(-Math.PI/2+Math.PI*i/N));
 for(let i=0;i<N;i++){
  const t=-Math.PI/2+Math.PI*(i+.5)/N,x=radius*Math.sin(t),dy=radius*Math.cos(t);
  const height=XS.reduce((sum,p,j)=>{
   const r2=(x-sphere.x)**2+(dy*p-sphere.y)**2;
   return sum+WS[j]*(gap+r2/(sphere.R+Math.sqrt(sphere.R*sphere.R-r2)));
  },0);
  total+=height*dy**2*Math.PI/N;volumes.push(total);
 }
 return {capacity:total,edges,volumes};
}

export function wetFront(profile,delivered){
 const {capacity,edges,volumes}=profile;
 if(delivered<=0)return edges[0];
 if(delivered>=capacity)return edges.at(-1);
 let lo=0,hi=volumes.length-1;
 while(hi-lo>1){
  const mid=(lo+hi)>>1;
  if(volumes[mid]<=delivered)lo=mid;else hi=mid;
 }
 return edges[lo]+(edges[hi]-edges[lo])*(delivered-volumes[lo])/(volumes[hi]-volumes[lo]);
}

const bounded=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
export function turnMetering(s,id,turns){
 const f=s.fluid;
 if(id==='fluid:valve')f.valve=bounded(f.valve+4*turns,0,1);
 else if(id==='lamp:exposure')f.exposure=bounded(f.exposure+turns*2,0,8);
 else if(id==='fluid:piston'&&portOpen(f)){
  // The plug's rotating bore must overlap the fixed inlet port.
  // Reverse travel recovers liquid before air re-enters at the vent.
  f.piston=bounded(f.piston+turns*metering(s).pitch,0,FLUID.travel);
 }
}
export function updateFill(s,profile){
 const f=s.fluid,delivered=f.piston*volumePerMillimetre(s);
 f.capacity=profile.capacity;
 f.liquidVolume=Math.min(delivered,profile.capacity);
 f.overflow=Math.max(0,delivered-profile.capacity);
 f.front=wetFront(profile,delivered);
 f.fraction=f.liquidVolume/profile.capacity;
}
