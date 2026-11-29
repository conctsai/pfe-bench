// Task-local cylindrical finite-volume geometry, SI throughout. Two equal-area
// radial rings, four equal-height slices. Blind bores lie wholly in the core.
// The azimuthal direction is averaged; this is not a 3-D CFD/solid mesh.
export function cylinderGrid({radius,height,bottom=0,bores=[]}) {
 const r=[0,radius/Math.sqrt(2),radius],dz=height/4;
 const rc=[0,1].map(j=>2*(r[j+1]**3-r[j]**3)/(3*(r[j+1]**2-r[j]**2)));
 const cells=[];
 for(let z=0;z<4;z++)for(let j=0;j<2;j++) {
  const lo=bottom+z*dz,hi=lo+dz,A=Math.PI*(r[j+1]**2-r[j]**2);
  const voidV=j===0?bores.reduce((a,b)=>a+Math.PI*b.radius**2*Math.max(0,hi-Math.max(lo,bottom+height-b.depth)),0):0;
  cells.push({index:2*z+j,z,j,lo,hi,center:(lo+hi)/2,ri:r[j],ro:r[j+1],radius:rc[j],area:A,volume:A*dz-voidV});
 }
 const volume=cells.reduce((a,c)=>a+c.volume,0);
 for(const c of cells)c.fraction=c.volume/volume;
 const edges=[];
 for(let z=0;z<4;z++)edges.push({a:2*z,b:2*z+1,shape:2*Math.PI*r[1]*dz/(rc[1]-rc[0])});
 for(let z=0;z<3;z++)for(let j=0;j<2;j++) {
  const face=bottom+(z+1)*dz;
  const area=cells[j].area-(j===0?bores.reduce((a,b)=>a+(face>bottom+height-b.depth?Math.PI*b.radius**2:0),0):0);
  edges.push({a:2*z+j,b:2*(z+1)+j,shape:area/dz});
 }
 return {cells,edges,volume,radii:r,dz};
}
// Every internal link is entered once, with equal and opposite powers.
export function exchange(power,a,b,conductance,T) {
 const q=conductance*(T[a]-T[b]);power[a]-=q;power[b]+=q;
}
export const overlap=(a,b,c,d)=>Math.max(0,Math.min(b,d)-Math.max(a,c));
