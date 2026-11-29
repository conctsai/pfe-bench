// Shared visible surfaces and collision hulls. Dimensions are only used at construction.
export function specimenMesh({D,d,H},segments=256){
 const sectors=[],positions=[],normals=[];
 const quad=(a,b,c,e,n)=>{for(const p of [a,b,e,b,c,e]){positions.push(...p);normals.push(...n(p));}};
 for(let i=0;i<segments;i++){
  const a=i*2*Math.PI/segments,b=(i+1)*2*Math.PI/segments;
  const point=(r,t,z)=>[r*Math.cos(t),r*Math.sin(t),z];
  const v=[-H/2,H/2].flatMap(z=>[point(d/2,a,z),point(D/2,a,z),point(D/2,b,z),point(d/2,b,z)]);
  sectors.push(v);
  quad(v[1],v[2],v[6],v[5],p=>[p[0]/(D/2),p[1]/(D/2),0]);
  quad(v[3],v[0],v[4],v[7],p=>[-p[0]/(d/2),-p[1]/(d/2),0]);
  quad(v[4],v[5],v[6],v[7],()=>[0,0,1]);
  quad(v[3],v[2],v[1],v[0],()=>[0,0,-1]);
 }
 return {sectors,positions,normals,segments};
}
